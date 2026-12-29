'use client';

import dynamic from 'next/dynamic';
import type { Timeline } from '@/lib/parse/timeline';
import { usePrayerSettings } from '@/lib/prayer/usePrayer';

const PrayerLine = dynamic(() => import('./PrayerLine'), { ssr: false });

/** Nothing at all, not even its code, until the member turns it on. */
export function PrayerCard({ timeline }: { timeline: Timeline }) {
  const { settings } = usePrayerSettings(timeline);
  return settings.shown ? <PrayerLine timeline={timeline} settings={settings} /> : null;
}
