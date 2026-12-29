import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lightPalette, tripMapStyle } from '../../apps/web/components/map/mapStyle';

/**
 * Makes the guide's kept streets small (docs/plans/guide-live-screens.md, 2.1):
 * a city's tile is mostly shops, house numbers and borders, which the app's
 * map does not draw, and a font has twice the letters that the names there are
 * written with. The recorder does it with what it kept; by hand, after a change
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

/** The tile with only the layers the map draws. */
export const trimTile = (tile: Buffer) =>
  Buffer.concat(
    layersOf(tile)
      .filter(({ name }) => drawnLayers.includes(name))
      .map(({ layer }) => layer.raw),
  );

/** The letters of the names a tile puts on the map (Layer: features 2, keys 3, values 4; Feature.tags 2). */
export function lettersOf(tile: Buffer): string {
  let names = '';
  for (const { layer } of layersOf(tile)) {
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

const lengthOf = (message: Buffer) => {
  const out: number[] = [];
  let n = message.length;
  for (; n > 127; n = Math.floor(n / 128)) out.push((n % 128) | 128);
  return Buffer.from([...out, n]);
};

/** A block of a font with only these letters (glyphs.stacks = 1; fontstack.glyphs = 3; glyph.id = 1). */
export function trimLetters(font: Buffer, wanted: Set<number>): Buffer {
  const stacks = [...fieldsOf(font)].map((stack) => {
    const kept = [...fieldsOf(bytes(stack))].filter(
      (f) =>
        f.no !== 3 || wanted.has([...fieldsOf(bytes(f))].find((g) => g.no === 1)!.value as number),
    );
    const body = Buffer.concat(kept.map((f) => f.raw));
    return Buffer.concat([Buffer.from([(1 << 3) | 2]), lengthOf(body), body]);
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
  json.vector_layers = drawnLayers.map((id) => ({ id, fields: {} }));
  writeFileSync(index, `${JSON.stringify(json)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) trimStreets();
