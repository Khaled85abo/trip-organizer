'use client';

import { MoonStar } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { countryOfTimeZone, utcToZonedDate } from '@trip-organizer/shared';
import { Link } from '@/i18n/navigation';
import type { Timeline } from '@/lib/parse/timeline';
import { methodFor, type PrayerSettings } from '@/lib/prayer/settings';
import {
  nextDay,
  nextFastTime,
  nextPrayer,
  placeOf,
  prayerDay,
  tripDays,
} from '@/lib/prayer/times';
import { buildPoints } from '@/lib/trip/points';

/**
 * The next prayer as a quiet line on My Trip, for the member who asked for it
 * (docs/plans/shared-moments.md, section 4). Loaded only then.
 */
export default function PrayerLine({
  timeline,
  settings,
}: {
  timeline: Timeline;
  settings: PrayerSettings;
}) {
  const t = useTranslations('prayer');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { trip } = timeline;
  const tz = trip.timeZone;
  const today = utcToZonedDate(now, tz);
  const shown = useMemo(() => {
    if (!tripDays(trip).includes(today)) return null;
    const place = placeOf(
      buildPoints(timeline),
      now,
      trip.destinationGeo && { geo: trip.destinationGeo, name: trip.destination },
    );
    if (!place) return null;
    const rule = {
      method: settings.method ?? methodFor(countryOfTimeZone(tz)),
      lateAsr: settings.lateAsr,
    };
    const day = prayerDay(today, place.geo, rule);
    const after = prayerDay(nextDay(today), place.geo, rule);
    return { next: nextPrayer(day, after, now), fast: nextFastTime(day, after, now) };
  }, [timeline, trip, tz, today, now, settings]);
  if (!shown) return null;
  const time = (at: Date) =>
    format.dateTime(at, { hour: 'numeric', minute: '2-digit', timeZone: tz });
  return (
    <Link
      href={`/trips/${trip.id}/prayer`}
      className="card bg-surface-raised/92 flex min-h-11 w-fit flex-wrap items-center gap-x-3 gap-y-0.5 rounded-pill px-4 py-2 text-sm text-text"
    >
      <MoonStar aria-hidden className="size-4 shrink-0 text-primary" />
      <span className="font-bold">
        {t('nextLine', { prayer: t(`names.${shown.next.prayer}`), time: time(shown.next.at) })}
      </span>
      {settings.fasting ? (
        <span className="text-text-muted">
          {t(shown.fast.kind === 'iftar' ? 'iftarLine' : 'suhoorLine', {
            time: time(shown.fast.at),
          })}
        </span>
      ) : null}
    </Link>
  );
}
