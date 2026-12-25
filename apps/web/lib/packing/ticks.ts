'use client';

import { useMemo } from 'react';
import { useLocal, writeLocal } from '@/lib/storage/local';

/**
 * Packing ticks, on this phone only, per account and trip
 * (docs/plans/day-companions.md, D7); wiped at sign-out with the kept data.
 */
export const ticksKey = (userId: string, tripId: string) => `to_packing:${userId}:${tripId}`;

/** The stored ticks; a value that is not a list of ids counts as none. */
export function parseTicks(stored: string | null): Set<string> {
  try {
    const list: unknown = stored ? JSON.parse(stored) : [];
    return new Set(
      Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

export function usePackingTicks(userId: string, tripId: string) {
  const key = ticksKey(userId, tripId);
  const stored = useLocal(key);
  const ticked = useMemo(() => parseTicks(stored), [stored]);
  const toggle = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    writeLocal(key, JSON.stringify([...next]));
  };
  return { ticked, toggle };
}
