'use client';

import { useMemo } from 'react';
import { readLocal, useLocal, writeLocal } from '@/lib/storage/local';

/**
 * The cards a member passed on (docs/plans/playful-planning.md, section 5):
 * kept on this phone and nowhere else. Only hearts go to the server, so nobody
 * can ask who did not want to go swimming.
 */
const key = (tripId: string) => `to_wishes:${tripId}`;
/** *Not now* on the card that offers them. */
export const offerKey = (tripId: string) => `to_wishes:offer:${tripId}`;

const parse = (raw: string | null): string[] => {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

export function usePassed(tripId: string): string[] {
  const raw = useLocal(key(tripId));
  return useMemo(() => parse(raw), [raw]);
}

export function setPassed(tripId: string, kind: string, on: boolean) {
  const others = parse(readLocal(key(tripId))).filter((k) => k !== kind);
  writeLocal(key(tripId), JSON.stringify(on ? [...others, kind] : others));
}

export function forgetPassed(tripId: string) {
  writeLocal(key(tripId), null);
}
