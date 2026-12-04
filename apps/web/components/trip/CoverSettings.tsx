'use client';

import { ImagePlus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { UploadButton } from '@/components/files/UploadButton';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { useRouter } from '@/i18n/navigation';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { TripInfo } from '@/lib/parse/timeline';
import { useQueryClient } from '@tanstack/react-query';

/**
 * The cover photo in trip settings: upload, replace or remove it, and choose
 * whether its colour becomes the trip's accent (contrast-corrected for every
 * theme and mode before use).
 */
export function CoverSettings({ trip }: { trip: TripInfo }) {
  const t = useTranslations('settings.cover');
  const tr = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = async (params: { uploadId?: string | null; useAccent: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      await cloud('setTripCover', { tripId: trip.id, ...params }, sessionToken);
      await queryClient.invalidateQueries({ queryKey: ['file', 'Trip', trip.id] });
      await queryClient.invalidateQueries({ queryKey: ['trip', trip.id] });
      router.refresh();
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card flex flex-col gap-4 p-5" aria-labelledby="cover-heading">
      <h2 id="cover-heading" className="font-display text-2xl">
        {t('title')}
      </h2>
      <p className="text-sm text-text-muted">{t('body')}</p>
      {trip.cover ? (
        <SecureImage
          objectClass="Trip"
          objectId={trip.id}
          variant="full"
          alt={t('current')}
          className="aspect-[3/1] w-full rounded-control"
        />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <UploadButton
          tripId={trip.id}
          purpose="cover"
          label={trip.cover ? t('replace') : t('add')}
          icon={<ImagePlus aria-hidden className="size-4" />}
          disabled={busy}
          onUploaded={({ uploadId }) => apply({ uploadId, useAccent: Boolean(trip.accent) })}
        />
        {trip.cover ? (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => void apply({ uploadId: null, useAccent: false })}
          >
            <Trash2 aria-hidden className="size-4" />
            {t('remove')}
          </Button>
        ) : null}
      </div>
      {trip.cover?.dominant ? (
        <Switch
          checked={Boolean(trip.accent)}
          disabled={busy}
          onChange={(useAccent) => void apply({ useAccent })}
          label={t('useAccent')}
          description={t('useAccentHint')}
        />
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </section>
  );
}
