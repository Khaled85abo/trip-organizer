/**
 * The trip map's sources, and their copies on the phone (docs/plans/offline.md,
 * step 5, D4). The worker keeps the tiles, label fonts and tile index the map
 * loads, network first, while a trip is in its window, least recently used out
 * above 15 MB. It learns the map's addresses from its own URL (`workerUrl`),
 * so a worker woken by a tile request knows at once that it is one, and its
 * own security policy allows exactly those origins (next.config.ts).
 */
export const TILES_CACHE = 'kept-tiles';
export const MAX_TILE_BYTES = 15 * 1024 * 1024;

/** OpenFreeMap (OpenStreetMap data, no key), a provisional answer to Q7. */
export const DEFAULT_TILES = 'https://tiles.openfreemap.org/planet';
export const DEFAULT_GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export interface MapSources {
  /** A TileJSON URL for vector tiles in the OpenMapTiles schema; null: no streets. */
  tiles: string | null;
  /** The label fonts' URL template (`{fontstack}`, `{range}`). */
  glyphs: string;
}

/** The sources from their settings: unset is OpenFreeMap; tiles `off` draws plain land. */
export function resolveMapSources(env: { tiles?: string; glyphs?: string }): MapSources {
  return {
    tiles: env.tiles === 'off' ? null : (env.tiles ?? DEFAULT_TILES),
    glyphs: env.glyphs ?? DEFAULT_GLYPHS,
  };
}

/** The service worker's address, carrying the map's. */
export function workerUrl(sources: MapSources): string {
  const params = new URLSearchParams();
  if (sources.tiles) params.set('tiles', sources.tiles);
  params.set('glyphs', sources.glyphs);
  return `/sw.js?${params}`;
}

/** The origins the map loads from: what the worker may fetch. */
export function mapOrigins(sources: MapSources): string[] {
  const origin = (value: string | null) => {
    try {
      return value ? new URL(value.replace(/[{}]/g, '')).origin : null;
    } catch {
      return null;
    }
  };
  return [...new Set([origin(sources.tiles), origin(sources.glyphs)].filter(Boolean) as string[])];
}

/** How much the kept streets take, in bytes (the worker writes each copy's size). */
export async function keptTilesBytes(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const cache = await caches.open(TILES_CACHE);
  let total = 0;
  for (const request of await cache.keys()) {
    const copy = await cache.match(request);
    total += Number(copy?.headers.get('x-kept-size')) || 0;
  }
  return total;
}

/** Forgets the kept streets (sign-out; the worker drops them too on `forget`). */
export async function forgetKeptTiles(): Promise<void> {
  if (typeof caches !== 'undefined') await caches.delete(TILES_CACHE).catch(() => false);
}
