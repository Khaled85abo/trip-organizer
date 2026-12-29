'use client';

import { useMemo } from 'react';
import type { Timeline } from '@/lib/parse/timeline';
import { readLocal, useLocal, writeLocal } from '@/lib/storage/local';
import { prayerKey, readPrayer, type PrayerSettings } from './settings';

/** What this member chose about prayer times, on this phone alone. */
export function usePrayerSettings(timeline: Timeline) {
  const key = prayerKey(timeline.me.userId);
  const raw = useLocal(key);
  const settings = useMemo(() => readPrayer(raw), [raw]);
  /** False when the phone would not keep it (private mode, no space). */
  const change = (part: Partial<PrayerSettings>): boolean => {
    const next = JSON.stringify({ ...readPrayer(readLocal(key)), ...part });
    writeLocal(key, next);
    return readLocal(key) === next;
  };
  return { settings, change };
}
