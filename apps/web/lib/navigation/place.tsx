'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import { usePathname } from '@/i18n/navigation';

/**
 * Where a trip's screen is in the app. Normally that is the address; a live
 * screen of the guide (docs/plans/guide-live-screens.md) has an address of its
 * own and says which screen of the app it stands for, so that the right tab is
 * lit and My Trip has its weather.
 */
const Place = createContext<string | null>(null);

/** `path` as the app has it, without the language: `/trips/abc/packing`. */
export function PlaceProvider({ path, children }: { path: string; children: ReactNode }) {
  return <Place.Provider value={path}>{children}</Place.Provider>;
}

/** The path without the language, as next-intl's `usePathname` gives it. */
export function useAppPathname(): string {
  const address = usePathname();
  return useContext(Place) ?? address;
}

/** Under a trip's layout: which of its screens is open (`packing`); null on My Trip itself. */
export function useTripSegment(): string | null {
  const segment = useSelectedLayoutSegment();
  const place = useContext(Place);
  return place === null ? segment : (place.split('/')[3] ?? null);
}
