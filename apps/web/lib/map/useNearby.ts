'use client';

import { useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { GeoPoint } from '@trip-organizer/shared';
import { useMapSources } from '@/components/map/mapSources';
import {
  boundsAround,
  nearest,
  PLACES_ZOOM,
  readPlaces,
  tilesIn,
  type Away,
  type Bounds,
  type Essential,
  type NearbyPlace,
} from './nearby';

const get = async (url: string) => {
  const res = await fetch(url);
  // Nothing in this square, as at sea.
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`Tile ${res.status}`);
  return res;
};

/**
 * The places in a part of the map, from the tiles the map itself uses. It asks
 * without a connection as well: the worker answers with what the phone keeps.
 */
export function usePlaces(bounds: Bounds | null): { places: NearbyPlace[]; pending: boolean } {
  const { tiles: indexUrl } = useMapSources();
  const wanted = bounds && indexUrl ? tilesIn(bounds) : [];
  const index = useQuery({
    queryKey: ['mapTiles', indexUrl],
    enabled: wanted.length > 0,
    staleTime: Infinity,
    networkMode: 'always',
    queryFn: async () => {
      const found = (await (await get(indexUrl!))?.json()) as { tiles?: string[] } | undefined;
      return found?.tiles?.[0] ?? null;
    },
  });
  const template = index.data;
  const results = useQueries({
    queries: wanted.map((tile) => ({
      queryKey: ['mapPlaces', template, tile.x, tile.y],
      enabled: Boolean(template),
      staleTime: Infinity,
      gcTime: 30 * 60_000,
      networkMode: 'always' as const,
      queryFn: async () => {
        const address = template!
          .replace('{z}', String(PLACES_ZOOM))
          .replace('{x}', String(tile.x))
          .replace('{y}', String(tile.y));
        const res = await get(new URL(address, new URL(indexUrl!, window.location.href)).href);
        return res ? readPlaces(await res.arrayBuffer(), tile) : [];
      },
    })),
    combine: (all) => ({
      places: all.flatMap((r) => r.data ?? []),
      pending: all.some((r) => r.isLoading),
    }),
  });
  return { places: results.places, pending: index.isLoading || results.pending };
}

/** The nearest of the kinds asked for around a place, with how far each is. */
export function useNearest(
  geo: GeoPoint | null | undefined,
  kinds: readonly Essential[],
  within = 800,
): { found: Away[]; pending: boolean } {
  const { places, pending } = usePlaces(geo && kinds.length ? boundsAround(geo, within) : null);
  const found = useMemo(
    () =>
      geo
        ? nearest(
            places.filter((p) => kinds.includes(p.kind)),
            geo,
            within,
          )
        : [],
    [geo, places, kinds, within],
  );
  return { found, pending };
}
