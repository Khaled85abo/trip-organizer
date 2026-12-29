import { distanceMeters, type GeoPoint } from '@trip-organizer/shared';

/**
 * What a group looks for on the way (docs/plans/close-at-hand.md, section 5),
 * read on the phone from the same map tiles that draw the streets: nobody is
 * asked, so nobody learns what was looked for, and what the phone keeps of
 * the map (lib/offline/mapSources.ts) answers without a connection too.
 */
export const essentials = ['toilet', 'water', 'pharmacy', 'atm'] as const;
export type Essential = (typeof essentials)[number];

/** OpenMapTiles' names for them, in the `poi` layer. */
const inTiles: Record<string, Essential> = {
  toilets: 'toilet',
  drinking_water: 'water',
  pharmacy: 'pharmacy',
  atm: 'atm',
};
export const essentialOf = (subclass: unknown, group: unknown): Essential | undefined =>
  inTiles[String(subclass)] ?? inTiles[String(group)];

/** The zoom whose tiles hold every place of a street; further in, the same tiles are drawn larger. */
export const PLACES_ZOOM = 14;
/** Never more tiles at once than a phone's screen needs. */
export const MAX_TILES = 9;

export interface NearbyPlace {
  id: string;
  kind: Essential;
  geo: GeoPoint;
  /** Its own name, where it has one: a pharmacy's, a bank's. */
  name: string | null;
}

export interface TileId {
  x: number;
  y: number;
}

const SIDE = 2 ** PLACES_ZOOM;
const clamp = (n: number) => Math.min(SIDE - 1, Math.max(0, n));

export function tileOf({ lat, lng }: GeoPoint): TileId {
  const r = (Math.min(85.0511, Math.max(-85.0511, lat)) * Math.PI) / 180;
  return {
    x: clamp(Math.floor(((lng + 180) / 360) * SIDE)),
    y: clamp(Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * SIDE)),
  };
}

export interface Bounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** The tiles a view needs, the middle ones first. */
export function tilesIn({ north, south, east, west }: Bounds): TileId[] {
  const from = tileOf({ lat: north, lng: west });
  const to = tileOf({ lat: south, lng: east });
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const tiles: TileId[] = [];
  // Not a view across the date line, or of half the world.
  if (to.x < from.x || (to.x - from.x + 1) * (to.y - from.y + 1) > 64) return [];
  for (let x = from.x; x <= to.x; x++) for (let y = from.y; y <= to.y; y++) tiles.push({ x, y });
  const away = (t: TileId) => (t.x - middle.x) ** 2 + (t.y - middle.y) ** 2;
  return tiles.sort((a, b) => away(a) - away(b)).slice(0, MAX_TILES);
}

export function boundsAround({ lat, lng }: GeoPoint, metres: number): Bounds {
  const dLat = metres / 111_320;
  const dLng = dLat / Math.max(Math.cos((lat * Math.PI) / 180), 0.1);
  return { north: lat + dLat, south: lat - dLat, east: lng + dLng, west: lng - dLng };
}

/** The places of a tile that somebody may need. The reader is loaded with the first one. */
export async function readPlaces(tile: ArrayBuffer, { x, y }: TileId): Promise<NearbyPlace[]> {
  const [{ VectorTile }, { PbfReader }] = await Promise.all([
    import('@mapbox/vector-tile'),
    import('pbf'),
  ]);
  const layer = new VectorTile(new PbfReader(tile)).layers.poi;
  const places: NearbyPlace[] = [];
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const feature = layer!.feature(i);
    const { subclass, class: group, name } = feature.properties;
    const kind = essentialOf(subclass, group);
    if (!kind) continue;
    const { geometry } = feature.toGeoJSON(x, y, PLACES_ZOOM);
    if (geometry.type !== 'Point') continue;
    const [lng, lat] = geometry.coordinates as [number, number];
    places.push({
      id: `${x}/${y}/${i}`,
      kind,
      geo: { lat, lng },
      name: typeof name === 'string' && name.trim() ? name.trim() : null,
    });
  }
  return places;
}

export type Away = NearbyPlace & { metres: number };

/** The places within reach, the nearest first. */
export function nearest(places: readonly NearbyPlace[], from: GeoPoint, within: number): Away[] {
  return places
    .map((p) => ({ ...p, metres: distanceMeters(from, p.geo) }))
    .filter((p) => p.metres <= within)
    .sort((a, b) => a.metres - b.metres);
}

/** The kinds chosen on this phone: `toilet,atm`. */
export const NEARBY_KEY = 'to_nearby';
export function chosenKinds(stored: string | null): Essential[] {
  const kept = new Set((stored ?? '').split(','));
  return essentials.filter((kind) => kept.has(kind));
}
