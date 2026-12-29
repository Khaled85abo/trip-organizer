import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lightPalette, tripMapStyle } from '../../apps/web/components/map/mapStyle';
import { essentialOf } from '../../apps/web/lib/map/nearby';

/**
 * Makes the guide's kept streets small (docs/plans/guide-live-screens.md, 2.1):
 * a city's tile is mostly shops, house numbers and borders, which the app's
 * map does not draw, and a font has twice the letters that the names there are
 * written with. Of its places only those stay that the app looks for
 * (lib/map/nearby.ts): the nearest toilet, water, a pharmacy, a cash machine. The recorder does it with what it kept; by hand, after a change
 * of the map's style that needs no other layers:
 *
 *   npx tsx e2e/guide/streets.ts
 */
export const MAP = fileURLToPath(new URL('../../apps/web/public/guide/map', import.meta.url));

const style = tripMapStyle({ tilesUrl: 'tiles', glyphsUrl: 'letters', palette: lightPalette });
/** The layers of a tile that the app's map draws. */
export const drawnLayers = [
  ...new Set(style.layers.flatMap((l) => ('source-layer' in l && l['source-layer']) || [])),
].sort();
/** The layer the app reads the nearest places from, without drawing it. */
const PLACES = 'poi';
export const keptLayers = [...drawnLayers, PLACES].sort();

/** A field of a protobuf message: its number, its value and its bytes, number and all. */
interface Field {
  no: number;
  value: number | Buffer;
  raw: Buffer;
}

/** The fields of a protobuf message, without knowing its schema. */
export function* fieldsOf(message: Buffer): Generator<Field> {
  let at = 0;
  const varint = () => {
    let value = 0;
    let unit = 1;
    let byte: number;
    do {
      byte = message[at++]!;
      value += (byte & 127) * unit;
      unit *= 128;
    } while (byte > 127);
    return value;
  };
  while (at < message.length) {
    const start = at;
    const tag = varint();
    const wire = tag & 7;
    let value: number | Buffer = 0;
    if (wire === 0) value = varint();
    else if (wire === 2) {
      const length = varint();
      value = message.subarray(at, (at += length));
    } else at += wire === 1 ? 8 : 4;
    yield { no: tag >> 3, value, raw: message.subarray(start, at) };
  }
}

const bytes = (field: Field | undefined) => (field ? (field.value as Buffer) : Buffer.alloc(0));
const text = (field: Field | undefined) => bytes(field).toString('utf8');

function varints(packed: Buffer): number[] {
  const values: number[] = [];
  let value = 0;
  let unit = 1;
  for (const byte of packed) {
    value += (byte & 127) * unit;
    unit *= 128;
    if (byte > 127) continue;
    values.push(value);
    value = 0;
    unit = 1;
  }
  return values;
}

/** A vector tile's layers (Tile.layers = 3; Layer.name = 1). */
export const layersOf = (tile: Buffer) =>
  [...fieldsOf(tile)]
    .filter((f) => f.no === 3)
    .map((layer) => ({ layer, name: text([...fieldsOf(bytes(layer))].find((f) => f.no === 1)) }));

const varint = (n: number) => {
  const out: number[] = [];
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return Buffer.from([...out, n]);
};

/** A field with a length: text, a message, or packed numbers. */
const field = (no: number, body: Buffer) =>
  Buffer.concat([varint((no << 3) | 2), varint(body.length), body]);

/**
 * The places layer with only what the app looks for: of each its kind, its
 * name and where it is (Layer: features 2, keys 3, values 4; Feature.tags 2).
 */
function trimPlaces(layer: Buffer): Buffer {
  const fields = [...fieldsOf(layer)];
  const keys = fields.filter((f) => f.no === 3).map(text);
  const values = fields.filter((f) => f.no === 4);
  const wanted = ['class', 'subclass', 'name'];
  const kept: Buffer[] = [];
  const numberOf = (value: Buffer) => {
    const at = kept.findIndex((k) => k.equals(value));
    return at < 0 ? kept.push(value) - 1 : at;
  };
  const features = fields.flatMap((feature) => {
    if (feature.no !== 2) return [];
    const parts = [...fieldsOf(bytes(feature))];
    const tags = varints(bytes(parts.find((f) => f.no === 2)));
    const has = new Map<string, Field>();
    for (let i = 0; i < tags.length; i += 2) has.set(keys[tags[i]!]!, values[tags[i + 1]!]!);
    const word = (key: string) => {
      const value = has.get(key);
      return value && text([...fieldsOf(bytes(value))].find((f) => f.no === 1));
    };
    if (!essentialOf(word('subclass'), word('class'))) return [];
    const own = wanted.flatMap((key, i) =>
      has.has(key) ? [varint(i), varint(numberOf(bytes(has.get(key))))] : [],
    );
    const rest = parts.filter((f) => f.no !== 2).map((f) => f.raw);
    return [field(2, Buffer.concat([field(2, Buffer.concat(own)), ...rest]))];
  });
  if (!features.length) return Buffer.alloc(0);
  return Buffer.concat([
    ...fields.filter((f) => f.no < 2 || f.no > 4).map((f) => f.raw),
    ...features,
    ...wanted.map((key) => field(3, Buffer.from(key))),
    ...kept.map((value) => field(4, value)),
  ]);
}

/** The tile with only the layers the app draws, and the places it looks for. */
export const trimTile = (tile: Buffer) =>
  Buffer.concat(
    layersOf(tile).flatMap(({ name, layer }) => {
      if (drawnLayers.includes(name)) return [layer.raw];
      const places = name === PLACES ? trimPlaces(bytes(layer)) : Buffer.alloc(0);
      return places.length ? [field(3, places)] : [];
    }),
  );

/** The letters of the names a tile puts on the map. */
export function lettersOf(tile: Buffer): string {
  let names = '';
  for (const { layer, name } of layersOf(tile)) {
    if (!drawnLayers.includes(name)) continue;
    const fields = [...fieldsOf(bytes(layer))];
    const keys = fields.filter((f) => f.no === 3).map(text);
    const values = fields.filter((f) => f.no === 4);
    for (const feature of fields.filter((f) => f.no === 2)) {
      const tags = varints(bytes([...fieldsOf(bytes(feature))].find((f) => f.no === 2)));
      for (let i = 0; i < tags.length; i += 2)
        if (/^name(:latin)?$/.test(keys[tags[i]!]!))
          names += text([...fieldsOf(bytes(values[tags[i + 1]!]))].find((f) => f.no === 1));
    }
  }
  return names;
}

/** A block of a font with only these letters (glyphs.stacks = 1; fontstack.glyphs = 3; glyph.id = 1). */
export function trimLetters(font: Buffer, wanted: Set<number>): Buffer {
  const stacks = [...fieldsOf(font)].map((stack) => {
    const kept = [...fieldsOf(bytes(stack))].filter(
      (f) =>
        f.no !== 3 || wanted.has([...fieldsOf(bytes(f))].find((g) => g.no === 1)!.value as number),
    );
    return field(1, Buffer.concat(kept.map((f) => f.raw)));
  });
  return Buffer.concat(stacks);
}

/** Trims every kept tile and font; doing it twice changes nothing more. */
export function trimStreets() {
  const files = readdirSync(MAP, { recursive: true }).map(String);
  const tiles = files.filter((f) => /\d+\/\d+\/\d+\.pbf$/.test(f));
  let names = '';
  for (const file of tiles) {
    const tile = trimTile(readFileSync(join(MAP, file)));
    writeFileSync(join(MAP, file), tile);
    names += lettersOf(tile);
  }
  // Some names are written in capitals (components/map/mapStyle.ts).
  const wanted = new Set([...`${names}${names.toUpperCase()}`].map((c) => c.codePointAt(0)!));
  for (const file of files.filter((f) => /\d+-\d+\.pbf$/.test(f)))
    writeFileSync(join(MAP, file), trimLetters(readFileSync(join(MAP, file)), wanted));
  // TileJSON's own list of what the tiles hold: `guide:check` compares it with the style.
  const index = join(MAP, 'streets.json');
  const json = JSON.parse(readFileSync(index, 'utf8')) as Record<string, unknown>;
  json.vector_layers = keptLayers.map((id) => ({ id, fields: {} }));
  writeFileSync(index, `${JSON.stringify(json)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) trimStreets();
