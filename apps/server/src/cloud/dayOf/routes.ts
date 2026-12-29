import { createHash } from 'node:crypto';
import {
  distanceMeters,
  tripRoutesInputSchema,
  type GeoPoint,
  type LegMode,
  type RoutedLeg,
} from '@trip-organizer/shared';
import { master, requireUser, tripAccess } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import {
  ferryLinesFromTile,
  osrmPoints,
  round,
  simplify,
  tilesBetween,
  waterPath,
  type LngLat,
} from './routing';

/**
 * `tripRoutes`: the way along streets, roads or ferry lines for each leg the
 * trip map draws (docs/04-features.md#trip-map-p3). The server asks the
 * router and reads the tiles, so members' phones talk to neither; only the
 * places of the trip leave the installation, never a member's position.
 * Answers are cached for 60 days in `RouteCache`. A leg that cannot be
 * routed comes back without points, and the map draws a gentle curve.
 */
const CACHE_DAYS = 60;
/** A leg that could not be routed is remembered for a day, so it is not asked again and again. */
const MISS_CACHE_MS = 24 * 3600_000;
const USER_AGENT = 'trip-organizer/1 (trip map)';
/** How near a leg's end must be to a place of the trip (docs/plans/security-review-2.md, S29). */
const NEAR_A_PLACE_M = 100;
/** Longer legs are drawn as curves: no router answer is worth megabytes of road. */
const MAX_LEG_M = 1_000_000;
/** The most a router answer or a tile may weigh. */
const MAX_ROUTE_BYTES = 5 * 1024 * 1024;
const MAX_TILE_BYTES = 2 * 1024 * 1024;

/** A response body, refused once it grows past `max` bytes. */
async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) throw new Error('Response too large');
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error('Response too large');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * The places of a trip, as the map draws them: each activity's place, and
 * where each transfer leaves from and arrives (web `MapScreen` `legsOf`).
 */
async function tripPlaces(Parse: ParseSdk, trip: InstanceType<ParseSdk['Object']>) {
  const activities = await new Parse.Query('Activity')
    .equalTo('trip', trip)
    .select('location', 'type', 'config')
    .limit(1000)
    .find(master);
  const places: GeoPoint[] = [];
  const add = (value: unknown) => {
    const geo = (value as { geo?: GeoPoint } | undefined)?.geo;
    if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) places.push(geo);
  };
  for (const activity of activities) {
    add(activity.get('location'));
    if (activity.get('type') === 'transport') {
      const config = activity.get('config') as { from?: unknown; to?: unknown } | undefined;
      add(config?.from);
      add(config?.to);
    }
  }
  return places;
}

const cacheKey = (by: LegMode, from: GeoPoint, to: GeoPoint) =>
  createHash('sha256')
    .update(
      `v1|${by}|${from.lat.toFixed(5)},${from.lng.toFixed(5)}|${to.lat.toFixed(5)},${to.lng.toFixed(5)}`,
    )
    .digest('hex');

/** The way a leg takes when it has been drawn already: the footprint asks no router of its own. */
export async function drawnRoute(Parse: ParseSdk, by: LegMode, from: GeoPoint, to: GeoPoint) {
  const row = await new Parse.Query('RouteCache')
    .equalTo('key', cacheKey(by, from, to))
    .first(master);
  return (row?.get('points') as LngLat[] | undefined) ?? null;
}

export function registerRoutes(Parse: ParseSdk, deps: CloudDeps) {
  let tileTemplate: { url: string; at: number } | null = null;

  const getJson = async (url: string) => {
    const res = await deps.fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok && res.status !== 400) throw new Error(`${res.status}`);
    return JSON.parse(Buffer.from(await readCapped(res, MAX_ROUTE_BYTES)).toString('utf8'));
  };

  const osrm = async (profile: 'foot' | 'car', from: GeoPoint, to: GeoPoint) => {
    const template = deps.config.ROUTER_URL;
    if (!template) return null;
    const url = `${template
      .replace('{profile}', profile)
      .replace(
        '{coordinates}',
        `${from.lng.toFixed(6)},${from.lat.toFixed(6)};${to.lng.toFixed(6)},${to.lat.toFixed(6)}`,
      )}?overview=full&geometries=geojson`;
    return osrmPoints(await getJson(url));
  };

  const ferryLines = async (from: GeoPoint, to: GeoPoint) => {
    const tilejson = deps.config.MAP_TILES_URL;
    if (!tilejson) return [];
    if (!tileTemplate || Date.now() - tileTemplate.at > 3600_000) {
      const tj = (await getJson(tilejson)) as { tiles?: string[] };
      if (!tj.tiles?.[0]) return [];
      tileTemplate = { url: tj.tiles[0], at: Date.now() };
    }
    // Zoom 11 shows the ferry lines; long legs use fewer, coarser tiles.
    let tiles = tilesBetween(from, to, 11);
    if (tiles.length > 40) tiles = tilesBetween(from, to, 9);
    if (tiles.length > 40) return [];
    const lines: LngLat[][] = [];
    await Promise.all(
      tiles.map(async (tile) => {
        const res = await deps.fetch(
          tileTemplate!.url
            .replace('{z}', String(tile.z))
            .replace('{x}', String(tile.x))
            .replace('{y}', String(tile.y)),
          { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) },
        );
        if (res.ok) lines.push(...ferryLinesFromTile(await readCapped(res, MAX_TILE_BYTES), tile));
      }),
    );
    return lines;
  };

  const route = async (by: LegMode, from: GeoPoint, to: GeoPoint): Promise<LngLat[] | null> => {
    const straight = distanceMeters(from, to);
    if (by === 'walk' || by === 'drive') {
      const profile = by === 'walk' && straight < 15_000 ? 'foot' : 'car';
      const found =
        (await osrm(profile, from, to)) ??
        (profile === 'foot' ? await osrm('car', from, to) : null);
      return found ? simplify(found.points, 3) : null;
    }
    if (by === 'water') {
      const path = waterPath(await ferryLines(from, to), from, to);
      return path ? simplify(path, 20) : null;
    }
    return null;
  };

  const remember = async (key: string, by: LegMode, points: LngLat[] | null) => {
    const row = new Parse.Object('RouteCache');
    row.set({
      key,
      by,
      ...(points ? { points } : {}),
      purgeAt: new Date(Date.now() + (points ? CACHE_DAYS * 24 * 3600_000 : MISS_CACHE_MS)),
    });
    row.setACL(new Parse.ACL());
    // A second request racing this one loses on the unique key, harmlessly.
    await row.save(null, master).catch(() => undefined);
  };

  Parse.Cloud.define('tripRoutes', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(tripRoutesInputSchema, request.params);
    const { trip } = await tripAccess(Parse, input.tripId, user);
    // Only legs between the trip's own places are routed: any coordinates a
    // member sent used to be, with heavy CPU and hundreds of tile downloads
    // per call (S29). Anything else is drawn as a curve.
    const places = await tripPlaces(Parse, trip);
    const known = (p: GeoPoint) => places.some((q) => distanceMeters(p, q) <= NEAR_A_PLACE_M);

    const legs: RoutedLeg[] = await Promise.all(
      input.legs.map(async ({ from, to, by }): Promise<RoutedLeg> => {
        const length = distanceMeters(from, to);
        // Next door, a train or a flight, too far, or not the trip's: nothing to route.
        if (length < 30 || length > MAX_LEG_M || by === 'rail' || by === 'air')
          return { by, points: null };
        if (!known(from) || !known(to)) return { by, points: null };
        const key = cacheKey(by, from, to);
        const cached = await new Parse.Query('RouteCache').equalTo('key', key).first(master);
        if (cached) return { by, points: (cached.get('points') as LngLat[] | undefined) ?? null };
        try {
          const found = await route(by, from, to);
          const points = found ? round(found) : null;
          await remember(key, by, points);
          return { by, points };
        } catch (err) {
          deps.logger.warn({ err: (err as Error).message, by }, 'Routing failed');
          await remember(key, by, null);
          return { by, points: null };
        }
      }),
    );
    return { legs };
  });
}
