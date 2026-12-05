import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { distanceMeters, type GeoPoint } from '@trip-organizer/shared';

/**
 * Routing for the trip map (docs/06-architecture.md#maps-places--weather).
 * Walks and drives go to an OSRM server; boats follow the ferry lines in the
 * map's own vector tiles, since no free router takes passenger boats. Pure
 * helpers here, so they can be tested without the network.
 */
export type LngLat = [number, number];

const toGeo = ([lng, lat]: LngLat): GeoPoint => ({ lat, lng });
const metres = (a: LngLat, b: LngLat) => distanceMeters(toGeo(a), toGeo(b));

/** Douglas–Peucker in metres (an equirectangular projection is plenty at this scale). */
export function simplify(points: LngLat[], tolerance: number): LngLat[] {
  if (points.length < 3) return points;
  const lat0 = (points[0]![1] * Math.PI) / 180;
  const xy = points.map(([lng, lat]) => [lng * 111_320 * Math.cos(lat0), lat * 110_540] as const);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [x1, y1] = xy[s]!;
    const [x2, y2] = xy[e]!;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    let best = -1;
    let far = 0;
    for (let i = s + 1; i < e; i++) {
      const [x, y] = xy[i]!;
      const d = Math.abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / len;
      if (d > far) {
        far = d;
        best = i;
      }
    }
    if (best > 0 && far > tolerance) {
      keep[best] = 1;
      stack.push([s, best], [best, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Five decimals: about a metre, and a small answer. */
export const round = (points: LngLat[]): LngLat[] =>
  points.map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]);

/**
 * The way by water from one pier to another along ferry lines. Lines are cut
 * at tile edges and piers, so ends closer than `snap` metres are joined, at a
 * cost (four times their length) that keeps the path on real lines wherever
 * there are any. Null when either end is far from every ferry line or the
 * lines do not connect.
 */
export function waterPath(
  lines: LngLat[][],
  from: GeoPoint,
  to: GeoPoint,
  { snap = 500, reach = 2000 }: { snap?: number; reach?: number } = {},
): LngLat[] | null {
  const key = ([lng, lat]: LngLat) => `${lng.toFixed(5)},${lat.toFixed(5)}`;
  const nodes = new Map<string, LngLat>();
  const edges = new Map<string, Map<string, number>>();
  const link = (a: string, b: string, w: number) => {
    if (a === b) return;
    const ea = edges.get(a)!;
    if ((ea.get(b) ?? Infinity) > w) {
      ea.set(b, w);
      edges.get(b)!.set(a, w);
    }
  };
  const node = (p: LngLat) => {
    const k = key(p);
    if (!nodes.has(k)) {
      nodes.set(k, p);
      edges.set(k, new Map());
    }
    return k;
  };
  for (const line of lines)
    for (let i = 1; i < line.length; i++)
      link(node(line[i - 1]!), node(line[i]!), metres(line[i - 1]!, line[i]!));
  if (nodes.size < 2 || nodes.size > 6000) return null;

  // Join loose ends: the first and last point of each line, which is where the gaps are.
  const ends = [...new Set(lines.flatMap((l) => [key(l[0]!), key(l[l.length - 1]!)]))];
  const all = [...nodes.keys()];
  for (const a of ends)
    for (const b of all) {
      const w = metres(nodes.get(a)!, nodes.get(b)!);
      if (w > 0 && w < snap) link(a, b, w * 4);
    }

  const nearest = (g: GeoPoint) => {
    let best: string | null = null;
    let bestW = Infinity;
    for (const [k, p] of nodes) {
      const w = distanceMeters(g, toGeo(p));
      if (w < bestW) {
        best = k;
        bestW = w;
      }
    }
    return bestW <= reach ? best : null;
  };
  const start = nearest(from);
  const end = nearest(to);
  if (!start || !end) return null;

  // Dijkstra; a few thousand nodes at most.
  const dist = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, string>();
  const open = new Set([start]);
  while (open.size) {
    let u: string | null = null;
    let best = Infinity;
    for (const k of open) {
      const d = dist.get(k)!;
      if (d < best) {
        best = d;
        u = k;
      }
    }
    if (u === null || u === end) break;
    open.delete(u);
    for (const [v, w] of edges.get(u)!) {
      const d = best + w;
      if (d < (dist.get(v) ?? Infinity)) {
        dist.set(v, d);
        prev.set(v, u);
        open.add(v);
      }
    }
  }
  if (!dist.has(end)) return null;
  const path: LngLat[] = [];
  for (let k: string | undefined = end; k; k = prev.get(k)) path.unshift(nodes.get(k)!);
  return [[from.lng, from.lat], ...path, [to.lng, to.lat]];
}

/** The tiles at zoom `z` that cover two points, with a margin of one tile. */
export function tilesBetween(a: GeoPoint, b: GeoPoint, z: number) {
  const n = 2 ** z;
  const x = (lng: number) => Math.floor(((lng + 180) / 360) * n);
  const y = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  };
  const xs = [x(Math.min(a.lng, b.lng)), x(Math.max(a.lng, b.lng))];
  const ys = [y(Math.max(a.lat, b.lat)), y(Math.min(a.lat, b.lat))];
  const tiles: { x: number; y: number; z: number }[] = [];
  for (let tx = xs[0]! - 1; tx <= xs[1]! + 1; tx++)
    for (let ty = ys[0]! - 1; ty <= ys[1]! + 1; ty++) tiles.push({ x: tx, y: ty, z });
  return tiles;
}

/** Ferry lines from vector tiles in the OpenMapTiles schema. */
export function ferryLinesFromTile(bytes: Uint8Array, tile: { x: number; y: number; z: number }) {
  const layer = new VectorTile(new PbfReader(bytes)).layers.transportation;
  const lines: LngLat[][] = [];
  if (!layer) return lines;
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    if (feature.properties.class !== 'ferry') continue;
    const geometry = feature.toGeoJSON(tile.x, tile.y, tile.z).geometry;
    if (geometry.type === 'LineString') lines.push(geometry.coordinates as LngLat[]);
    else if (geometry.type === 'MultiLineString')
      lines.push(...(geometry.coordinates as LngLat[][]));
  }
  return lines;
}

/** An OSRM answer's route, or null for NoRoute and anything unexpected. */
export function osrmPoints(body: unknown): { points: LngLat[]; metres: number } | null {
  const b = body as {
    code?: string;
    routes?: { distance?: number; geometry?: { coordinates?: LngLat[] } }[];
  };
  const route = b?.code === 'Ok' ? b.routes?.[0] : undefined;
  const points = route?.geometry?.coordinates;
  return points && points.length > 1 ? { points, metres: route?.distance ?? 0 } : null;
}

export { metres as metresBetween };
