'use client';

import { Compass, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { isSessionExpired } from '@/lib/parse/client';
import { useMyTrips, type TripSummary } from '@/lib/parse/trips';
import type { TripView } from '@/lib/trip/findTrips';
import { TripFinder } from './TripFinder';

export function TripList({ initialView }: { initialView?: TripView }) {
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
      requested={initialView}
    />
  );
}

/** The list in each of its states. Separate from data loading so Storybook and tests can show every state. */
export function TripListView({
  trips,
  loading,
  failed,
  onRetry,
  requested,
  now,
}: {
  trips: TripSummary[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry?: () => void;
  /** The view in the address (`?view=ended`), so Back returns to it. */
  requested?: TripView;
  /** Tests and stories fix the clock. */
  now?: Date;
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

  return <TripFinder trips={trips} requested={requested} now={now} />;
}
