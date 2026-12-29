'use client';

import { useQuery } from '@tanstack/react-query';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { pickText } from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { BUDGET_BYTES, clearKeptCopies, storageUsed } from '@/lib/offline/budget';
import { inKeepWindow } from '@/lib/offline/keep';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchMyTrips, myTripsKey } from '@/lib/parse/trips';

/**
 * *On this phone* in Settings (docs/plans/offline.md, step 7): how much the
 * app takes, for which trips, within the 50 MB budget; *Clear* gives up the
 * kept screens, files and streets (the trip's data and anything waiting to be
 * sent stay), and what the trips need now comes back while online.
 */
export function OnThisPhone() {
  const t = useTranslations('storage');
  const locale = useLocale();
  const format = useFormatter();
  const session = useParseSession();
  const { data: trips } = useQuery({
    queryKey: myTripsKey,
    queryFn: () => fetchMyTrips(session),
    staleTime: 10 * 60_000,
  });
  const [used, setUsed] = useState<number | null>(null);
  const [status, setStatus] = useState<'idle' | 'clearing' | 'cleared'>('idle');
  const [measured, setMeasured] = useState(0);

  useEffect(() => {
    let live = true;
    void storageUsed().then(({ used: bytes, estimated }) => {
      if (live) setUsed(estimated ? bytes : null);
    });
    return () => {
      live = false;
    };
  }, [measured]);

  if (typeof window === 'undefined' || !('caches' in window)) return null;
  const kept = (trips ?? []).filter((trip) => inKeepWindow(trip));
  const size =
    used === null
      ? null
      : format.number(Math.max(0.1, used / (1024 * 1024)), {
          style: 'unit',
          unit: 'megabyte',
          maximumFractionDigits: 1,
        });
  const names = format.list(kept.map((trip) => pickText(trip.title, locale)));

  const clear = async () => {
    setStatus('clearing');
    await clearKeptCopies();
    setStatus('cleared');
    setMeasured((n) => n + 1);
  };

  return (
    <div className="card flex flex-col gap-2 p-4">
      <div className="flex items-center gap-3">
        <AppIcon name="wifi" size="sm" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-text">{t('title')}</p>
          <p className="text-sm text-text-muted">
            {size === null
              ? kept.length
                ? t('forTripsUnknown', { trips: names })
                : t('nothing')
              : kept.length
                ? t('forTrips', { size, trips: names })
                : t('appOnly', { size })}
          </p>
        </div>
        <Button variant="secondary" disabled={status === 'clearing'} onClick={() => void clear()}>
          {status === 'clearing' ? t('clearing') : t('clear')}
        </Button>
      </div>
      <p role="status" className="text-xs text-text-muted">
        {status === 'cleared'
          ? t('cleared')
          : t('hint', { budget: Math.round(BUDGET_BYTES / (1024 * 1024)) })}
      </p>
    </div>
  );
}
