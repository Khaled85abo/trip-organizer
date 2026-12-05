'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { ARCHIVE_AFTER_DAYS, tripIsOver } from '@trip-organizer/shared';
import { SettingsSection } from '@/components/trip/SettingsSection';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useRouter } from '@/i18n/navigation';
import { cloud, errorDetail, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, type TripInfo } from '@/lib/parse/timeline';

/**
 * Archiving in the trip settings (docs/04-features.md#archive-and-memories):
 * when it happens by itself, what it means, and Archive now / Reopen.
 */
export function ArchiveSettings({ trip }: { trip: TripInfo }) {
  const t = useTranslations('memories');
  const tr = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archived = trip.status === 'archived';
  const archivesOn = new Date(
    new Date(trip.endDate).getTime() + (1 + ARCHIVE_AFTER_DAYS) * 24 * 3600_000,
  );

  const run = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await cloud('setTripArchived', { tripId: trip.id, archived: next }, sessionToken);
      await queryClient.invalidateQueries({ queryKey: timelineKey(trip.id) });
      router.refresh();
    } catch (err) {
      setError(errorDetail(err) ?? tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSection id="settings-archive" title={t('settingsTitle')} hint={t('settingsHint')}>
      <p className="text-sm text-text">
        {archived
          ? t('settingsArchived')
          : tripIsOver(trip)
            ? t('settingsSoon', {
                date: format.dateTime(archivesOn, { dateStyle: 'long', timeZone: trip.timeZone }),
              })
            : t('settingsLater', { days: ARCHIVE_AFTER_DAYS })}
      </p>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button
        variant="secondary"
        onClick={() => void run(!archived)}
        disabled={busy}
        className="w-full sm:w-fit"
      >
        {archived ? (
          <ArchiveRestore aria-hidden className="size-4" />
        ) : (
          <Archive aria-hidden className="size-4" />
        )}
        {archived ? t('reopen') : t('archiveNow')}
      </Button>
    </SettingsSection>
  );
}
