'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { publicEnv } from '@/lib/env';

/**
 * Where the map's streets come from: the server set for the app, or, in a live
 * screen of the guide (docs/plans/guide-live-screens.md, 2.5), the few files
 * kept with the guide.
 */
export interface MapSources {
  /** A TileJSON address; null draws only the land colour. */
  tiles: string | null;
  /** The fonts for the labels. */
  glyphs: string;
}

const Sources = createContext<MapSources>({
  tiles: publicEnv.mapTilesUrl,
  glyphs: publicEnv.mapGlyphsUrl,
});

export function MapSourcesProvider({
  sources,
  children,
}: {
  sources: MapSources;
  children: ReactNode;
}) {
  return <Sources.Provider value={sources}>{children}</Sources.Provider>;
}

export const useMapSources = () => useContext(Sources);
