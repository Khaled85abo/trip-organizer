import { describe, expect, it } from 'vitest';
import { curveBetween, legModeFor } from '@trip-organizer/shared';
import {
  osrmPoints,
  round,
  simplify,
  tilesBetween,
  waterPath,
  type LngLat,
} from '../src/cloud/dayOf/routing';

/** The pure parts of trip-map routing: no network, no server. */
describe('simplify', () => {
  it('drops points that add nothing and keeps the corners', () => {
    const line: LngLat[] = [
      [18.0, 59.0],
      [18.001, 59.0],
      [18.002, 59.0],
      [18.002, 59.001],
    ];
    expect(simplify(line, 5)).toEqual([
      [18.0, 59.0],
      [18.002, 59.0],
      [18.002, 59.001],
    ]);
  });

  it('rounds to five decimals', () => {
    expect(round([[18.0123456, 59.9876543]])).toEqual([[18.01235, 59.98765]]);
  });
});

describe('waterPath', () => {
  // Two ferry lines along a channel, cut 200 m apart (a pier, or a tile edge),
  // and a third line far away that must not be used.
  const west: LngLat[] = [
    [18.0, 59.3],
    [18.05, 59.31],
    [18.1, 59.3],
  ];
  const east: LngLat[] = [
    [18.1035, 59.3],
    [18.2, 59.29],
  ];
  const elsewhere: LngLat[] = [
    [19.0, 60.0],
    [19.1, 60.0],
  ];
  const from = { lat: 59.3001, lng: 17.9999 };
  const to = { lat: 59.2901, lng: 18.2001 };

  it('follows the ferry lines from pier to pier, across small gaps', () => {
    const path = waterPath([west, east, elsewhere], from, to)!;
    expect(path[0]).toEqual([from.lng, from.lat]);
    expect(path.at(-1)).toEqual([to.lng, to.lat]);
    // Through the bend of the channel, not straight across.
    expect(path).toContainEqual([18.05, 59.31]);
    expect(path.some(([lng]) => lng > 18.9)).toBe(false);
  });

  it('gives up when the lines do not connect, or the piers are far from any line', () => {
    expect(
      waterPath(
        [
          west,
          [
            [18.3, 59.3],
            [18.4, 59.3],
          ],
        ],
        from,
        { lat: 59.3, lng: 18.4 },
      ),
    ).toBe(null);
    expect(waterPath([west, east], { lat: 59.5, lng: 18.0 }, to)).toBeNull();
    expect(waterPath([], from, to)).toBeNull();
  });
});

describe('osrmPoints', () => {
  it('reads a route, and nothing from NoRoute or junk', () => {
    expect(
      osrmPoints({
        code: 'Ok',
        routes: [
          {
            distance: 806,
            geometry: {
              coordinates: [
                [18, 59],
                [18.1, 59.1],
              ],
            },
          },
        ],
      }),
    ).toEqual({
      points: [
        [18, 59],
        [18.1, 59.1],
      ],
      metres: 806,
    });
    expect(osrmPoints({ code: 'NoRoute' })).toBeNull();
    expect(osrmPoints('<html>')).toBeNull();
  });
});

describe('tilesBetween', () => {
  it('covers both points with a margin of one tile', () => {
    const tiles = tilesBetween({ lat: 59.3245, lng: 18.0779 }, { lat: 59.2876, lng: 18.9196 }, 11);
    expect(tiles.every((t) => t.z === 11)).toBe(true);
    expect(tiles.length).toBe(8 * 3);
  });
});

describe('legs the router does not follow', () => {
  it('maps transport modes to how a leg is routed', () => {
    expect(['bus', 'coach', 'car'].map(legModeFor)).toEqual(['drive', 'drive', 'drive']);
    expect(['ferry', 'boat'].map(legModeFor)).toEqual(['water', 'water']);
    expect([legModeFor('train'), legModeFor('flight'), legModeFor('other')]).toEqual([
      'rail',
      'air',
      'walk',
    ]);
    // Around town: a taxi drives, trams and the metro follow rails, a cable car flies.
    expect(['taxi', 'tram', 'metro', 'cableCar', 'bike', 'walk'].map(legModeFor)).toEqual([
      'drive',
      'rail',
      'rail',
      'air',
      'walk',
      'walk',
    ]);
  });

  it('draws a gentle curve from one end to the other, not a ruler line', () => {
    const a = { lat: 59.3, lng: 18.0 };
    const b = { lat: 59.3, lng: 19.0 };
    const curve = curveBetween(a, b);
    expect(curve[0]).toEqual([18.0, 59.3]);
    expect(curve.at(-1)).toEqual([19.0, 59.3]);
    expect(curve[12]![1]).toBeGreaterThan(59.35);
  });
});
