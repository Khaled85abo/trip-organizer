'use client';

import { Compass, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { tripIsOver } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { isSessionExpired } from '@/lib/parse/client';
import { useMyTrips, type TripSummary } from '@/lib/parse/trips';
import { TripCard } from './TripCard';

export function TripList() {
  const { data, error, isPending, refetch } = useMyTrips();
  const router = useRouter();

  useEffect(() => {
    if (isSessionExpired(error)) router.replace('/sign-in?expired=1');
  }, [error, router]);

  return (
    <TripListView
      trips={data}
      loading={isPending}
      failed={Boolean(error)}
      onRetry={() => void refetch()}
    />
  );
}

/** The list in each of its states. Separate from data loading so Storybook and tests can show every state. */
export function TripListView({
  trips,
  loading,
  failed,
  onRetry,
}: {
  trips: TripSummary[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations('trips');

  if (loading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={t('loading')}
        className="grid gap-4 sm:grid-cols-2"
      >
        {[0, 1].map((i) => (
          <div key={i} className="card overflow-hidden p-0">
            <Skeleton className="h-24 rounded-none" />
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (failed) {
    return (
      <EmptyState title={t('loadError')}>
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw aria-hidden className="size-4" />
          {t('retry')}
        </Button>
      </EmptyState>
    );
  }

  if (!trips || trips.length === 0) {
    return (
      <EmptyState
        illustration={<Compass className="floaty size-11" strokeWidth={1.5} />}
        title={t('empty.title')}
        body={
          <>
            <p>{t('empty.body')}</p>
            <p className="mt-2 text-sm">{t('empty.organizerHint')}</p>
            {/* New readers pick their own path in the guide (docs/plans/guide.md, 6). */}
            <p className="mt-2 text-sm">
              <Link href="/guide" className="font-bold text-primary underline">
                {t('empty.guide')}
              </Link>
            </p>
          </>
        }
      />
    );
  }

  // Trips that are over move to Memories, newest first: kept for good, one tap away.
  const over = (trip: TripSummary) =>
    trip.status === 'archived' || trip.status === 'wrapped' || tripIsOver(trip);
  const current = trips.filter((trip) => !over(trip));
  const memories = trips.filter(over).sort((a, b) => b.endDate.localeCompare(a.endDate));

  return (
    <>
      <p className="sr-only" aria-live="polite">
        {t('count', { count: trips.length })}
      </p>
      {current.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {current.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </ul>
      ) : null}
      {memories.length ? (
        <section aria-labelledby="memories" className={current.length ? 'mt-10' : undefined}>
          <SectionHeading id="memories" as="h2" title={t('memories')} hint={t('memoriesHint')} />
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {memories.map((trip) => (
              <TripCard key={trip.id} trip={trip} memory />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
