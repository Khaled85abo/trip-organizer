'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { capsuleTimes } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';
import { useCapsule } from '@/lib/parse/sharedMoments';
import type { TripInfo } from '@/lib/parse/timeline';
import { useLocal, writeLocal } from '@/lib/storage/local';

/** Kept on this phone: the member wants no card about this trip's capsule. */
export const capsuleDismissedKey = (tripId: string) => `to_capsule:${tripId}`;

/**
 * On My Trip from the first evening until the trip is over: the time capsule
 * can be written in (docs/plans/shared-moments.md, section 7). Gone once the
 * member put something in it, or said *Not now*; its page stays in Settings.
 */
export function CapsuleCard({ trip }: { trip: TripInfo }) {
  const now = useNow({ updateInterval: 5 * 60_000 });
  const dismissed = useLocal(capsuleDismissedKey(trip.id));
  const times = capsuleTimes({
    startDate: new Date(trip.startDate),
    endDate: new Date(trip.endDate),
    timeZone: trip.timeZone,
  });
  // The server is only asked while there is something to offer.
  if (dismissed || now < times.from || now >= times.sealedAt) return null;
  return <Offer trip={trip} opensAt={times.opensAt} />;
}

function Offer({ trip, opensAt }: { trip: TripInfo; opensAt: Date }) {
  const t = useTranslations('capsule');
  const format = useFormatter();
  const { data } = useCapsule(trip.id);
  if (!data || data.mine.length) return null;
  return (
    <section
      aria-labelledby="capsule-card"
      className="card bg-surface-raised/92 flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <AppIcon name="old-trips" size="md" />
        <div className="min-w-0 flex-1">
          <h2 id="capsule-card" className="text-lg font-extrabold text-text">
            {t('card.title')}
          </h2>
          <p className="text-sm text-text-muted">
            {t('card.body', {
              date: format.dateTime(opensAt, { dateStyle: 'long', timeZone: trip.timeZone }),
            })}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link href={`/trips/${trip.id}/capsule`}>{t('card.write')}</Link>
        </Button>
        <Button
          variant="ghost"
          onClick={() => writeLocal(capsuleDismissedKey(trip.id), 'dismissed')}
        >
          {t('card.notNow')}
        </Button>
      </div>
    </section>
  );
}
