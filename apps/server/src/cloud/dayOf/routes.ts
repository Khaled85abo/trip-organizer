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
const USER_AGENT = 'trip-organizer/1 (trip map)';

const cacheKey = (by: LegMode, from: GeoPoint, to: GeoPoint) =>
  createHash('sha256')
    .update(
      `v1|${by}|${from.lat.toFixed(5)},${from.lng.toFixed(5)}|${to.lat.toFixed(5)},${to.lng.toFixed(5)}`,
    )
    .digest('hex');

export function registerRoutes(Parse: ParseSdk, deps: CloudDeps) {
  let tileTemplate: { url: string; at: number } | null = null;

  const getJson = async (url: string) => {
    const res = await deps.fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok && res.status !== 400) throw new Error(`${res.status}`);
    return res.json();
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
        if (res.ok)
          lines.push(...ferryLinesFromTile(new Uint8Array(await res.arrayBuffer()), tile));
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

  Parse.Cloud.define('tripRoutes', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(tripRoutesInputSchema, request.params);
    await tripAccess(Parse, input.tripId, user);

    const legs: RoutedLeg[] = await Promise.all(
      input.legs.map(async ({ from, to, by }): Promise<RoutedLeg> => {
        // Next door, or a train or a flight: nothing to route.
        if (distanceMeters(from, to) < 30 || by === 'rail' || by === 'air')
          return { by, points: null };
        const key = cacheKey(by, from, to);
        const cached = await new Parse.Query('RouteCache').equalTo('key', key).first(master);
        if (cached) return { by, points: (cached.get('points') as LngLat[] | undefined) ?? null };
        try {
          const points = await route(by, from, to);
          if (!points) return { by, points: null };
          const row = new Parse.Object('RouteCache');
          row.set({
            key,
            by,
            points: round(points),
            purgeAt: new Date(Date.now() + CACHE_DAYS * 24 * 3600_000),
          });
          row.setACL(new Parse.ACL());
          // A second request racing this one loses on the unique key, harmlessly.
          await row.save(null, master).catch(() => undefined);
          return { by, points: round(points) };
        } catch (err) {
          deps.logger.warn({ err: (err as Error).message, by }, 'Routing failed');
          return { by, points: null };
        }
      }),
    );
    return { legs };
  });
}
