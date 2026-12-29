'use client';

import { useLocale, useNow, useTranslations } from 'next-intl';
import { capsuleTimes, isAnniversary, pickText } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { useCapsule } from '@/lib/parse/sharedMoments';
import { useMyTrips, type TripSummary } from '@/lib/parse/trips';
import { CapsuleNotes, ThreePhotos } from './CapsuleNotes';

/** Notes on the card; the rest are a tap away. */
const SHOWN = 2;

/**
 * *One year ago*, on top of Old trips for a month after a trip's first
 * anniversary (docs/plans/shared-moments.md, section 7).
 */
export function Anniversaries() {
  const now = useNow({ updateInterval: 60 * 60_000 });
  const { data } = useMyTrips();
  const due = (data ?? []).filter((trip) =>
    isAnniversary(
      capsuleTimes({
        startDate: new Date(trip.startDate),
        endDate: new Date(trip.endDate),
        timeZone: trip.timeZone,
      }),
      now,
    ),
  );
  if (!due.length) return null;
  return (
    <div className="flex flex-col gap-4">
      {due.map((trip) => (
        <YearAgo key={trip.id} trip={trip} />
      ))}
    </div>
  );
}

function YearAgo({ trip }: { trip: TripSummary }) {
  const t = useTranslations('capsule');
  const locale = useLocale();
  const { data } = useCapsule(trip.id);
  const more = data ? data.group.length - SHOWN : 0;
  const notes = Boolean(data && (data.group.length || data.mine.some((n) => n.text)));
  const heading = `year-ago-${trip.id}`;
  return (
    <section
      aria-labelledby={heading}
      className="card bg-surface-raised/92 flex flex-col gap-4 p-4 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <AppIcon name="old-trips" size="lg" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-text-muted">{t('yearAgo')}</p>
          <h2 id={heading} className="text-2xl font-extrabold text-text">
            <bdi>{pickText(trip.title, locale)}</bdi>
          </h2>
        </div>
      </div>
      <div className="grid items-start gap-4 md:auto-cols-fr md:grid-flow-col">
        <ThreePhotos tripId={trip.id} />
        {notes ? <CapsuleNotes capsule={data!} limit={SHOWN} /> : null}
      </div>
      <Button asChild variant="secondary" className="self-start">
        <Link href={`/trips/${trip.id}/${more > 0 ? 'capsule' : 'photos'}`}>
          {more > 0 ? t('moreNotes', { count: more }) : t('photos')}
        </Link>
      </Button>
    </section>
  );
}
