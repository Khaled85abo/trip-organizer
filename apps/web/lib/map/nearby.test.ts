import { PbfWriter } from 'pbf';
import { describe, expect, it } from 'vitest';
import type { GeoPoint } from '@trip-organizer/shared';
import {
  boundsAround,
  chosenKinds,
  MAX_TILES,
  nearest,
  PLACES_ZOOM,
  readPlaces,
  tileOf,
  tilesIn,
  type TileId,
} from './nearby';

const stockholm: GeoPoint = { lat: 59.3275, lng: 18.0543 };
const EXTENT = 4096;

/** Where a place is inside a tile, in the tile's own steps. */
function inTile({ lat, lng }: GeoPoint, { x, y }: TileId): [number, number] {
  const side = 2 ** PLACES_ZOOM;
  const r = (lat * Math.PI) / 180;
  return [
    Math.round((((lng + 180) / 360) * side - x) * EXTENT),
    Math.round((((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * side - y) * EXTENT),
  ];
}

/** A vector tile with one layer of named points, as the map's server sends them. */
function tile(layer: string, at: TileId, places: { geo: GeoPoint; tags: object }[]): ArrayBuffer {
  const keys: string[] = [];
  const values: string[] = [];
  const nth = (list: string[], item: string) =>
    list.includes(item) ? list.indexOf(item) : list.push(item) - 1;
  const zigzag = (n: number) => (n << 1) ^ (n >> 31);
  const pbf = new PbfWriter();
  pbf.writeMessage(
    3,
    (_: null, out: PbfWriter) => {
      out.writeStringField(1, layer);
      for (const { geo, tags } of places)
        out.writeMessage(
          2,
          (_f: null, feature: PbfWriter) => {
            feature.writePackedVarint(
              2,
              Object.entries(tags).flatMap(([k, v]) => [nth(keys, k), nth(values, String(v))]),
            );
            feature.writeVarintField(3, 1);
            feature.writePackedVarint(4, [9, ...inTile(geo, at).map(zigzag)]);
          },
          null,
        );
      for (const key of keys) out.writeStringField(3, key);
      for (const value of values)
        out.writeMessage(4, (_v: null, v: PbfWriter) => v.writeStringField(1, value), null);
      out.writeVarintField(5, EXTENT);
      out.writeVarintField(15, 2);
    },
    null,
  );
  const bytes = pbf.finish();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe('places nearby (docs/plans/close-at-hand.md, section 5)', () => {
  it('knows the tile a place is on', () => {
    expect(tileOf(stockholm)).toEqual({ x: 9013, y: 4818 });
    expect(tileOf({ lat: -89.9, lng: 180 })).toEqual({ x: 16383, y: 16383 });
  });

  it('reads toilets, water, pharmacies and cash machines out of the streets', async () => {
    const at = tileOf(stockholm);
    const near = { lat: 59.3278, lng: 18.055 };
    const read = await readPlaces(
      tile('poi', at, [
        { geo: near, tags: { class: 'toilets', subclass: 'toilets' } },
        { geo: stockholm, tags: { class: 'pharmacy', subclass: 'pharmacy', name: 'Apoteket' } },
        { geo: near, tags: { class: 'bank', subclass: 'atm', name: ' ' } },
        { geo: near, tags: { class: 'drinking_water', subclass: 'drinking_water' } },
        { geo: near, tags: { class: 'cafe', subclass: 'cafe', name: 'Kaffe' } },
      ]),
      at,
    );
    expect(read.map((p) => [p.kind, p.name])).toEqual([
      ['toilet', null],
      ['pharmacy', 'Apoteket'],
      ['atm', null],
      ['water', null],
    ]);
    expect(read[1]!.geo.lat).toBeCloseTo(stockholm.lat, 4);
    expect(read[1]!.geo.lng).toBeCloseTo(stockholm.lng, 4);
  });

  it('finds nothing in a tile without places, and does not fail', async () => {
    const at = tileOf(stockholm);
    expect(await readPlaces(tile('water', at, []), at)).toEqual([]);
    expect(await readPlaces(new ArrayBuffer(0), at)).toEqual([]);
  });

  it('asks for the tiles in view, the middle first, and never for a crowd of them', () => {
    const middle = tileOf(stockholm);
    const around = tilesIn(boundsAround(stockholm, 1200));
    expect(around[0]).toEqual(middle);
    expect(around.length).toBeLessThanOrEqual(MAX_TILES);
    expect(tilesIn({ north: 70, south: 50, west: 0, east: 30 })).toEqual([]);
    // Across the date line: nothing rather than the whole world.
    expect(tilesIn({ north: 1, south: 0, west: 179.9, east: -179.9 })).toEqual([]);
  });

  it('gives the nearest first, within reach', () => {
    const place = (id: string, lat: number) =>
      ({ id, kind: 'toilet', name: null, geo: { lat, lng: stockholm.lng } }) as const;
    const found = nearest(
      [place('far', 59.35), place('second', 59.33), place('first', 59.328)],
      stockholm,
      1200,
    );
    expect(found.map((p) => p.id)).toEqual(['first', 'second']);
    expect(Math.round(found[0]!.metres)).toBe(56);
  });

  it('remembers only kinds it knows', () => {
    expect(chosenKinds(null)).toEqual([]);
    expect(chosenKinds('atm,cafe,toilet')).toEqual(['toilet', 'atm']);
  });
});
