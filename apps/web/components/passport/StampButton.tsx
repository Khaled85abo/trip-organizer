'use client';

import { Stamp } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { stampOpen, type StampSource } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Link } from '@/i18n/navigation';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { useSendOrQueue } from '@/lib/offline/outbox';
import { errorKey } from '@/lib/parse/cloud';
import { passportKey, usePassportStamps } from '@/lib/parse/companions';
import type { TimelineActivity } from '@/lib/parse/timeline';

/**
 * *I was here* (docs/plans/day-companions.md, section 8): presses the step
 * into the member's passport, from 30 minutes before it until 2 hours after
 * it ends. Once stamped it says so, with the way to the passport.
 */
export function StampButton({
  tripId,
  activity,
  passportOn,
  source = 'here',
  now = new Date(),
}: {
  tripId: string;
  activity: TimelineActivity;
  passportOn: boolean;
  source?: StampSource;
  now?: Date;
}) {
  const t = useTranslations('passport');
  const tr = useTranslations();
  const { data: stamps } = usePassportStamps(passportOn);
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Often without signal (a souq, a mountain): the stamp waits in the outbox with the moment
  // it was asked for (docs/plans/offline.md, step 6), and the server checks that moment.
  const press = async () => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await sendOrQueue(
        'stampPassport',
        { tripId, activityId: activity.id, source, at: new Date().toISOString() },
        tripId,
      );
      if (outcome === 'sent') await queryClient.invalidateQueries({ queryKey: passportKey });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  if (!passportOn || activity.status === 'cancelled') return null;
  const stamped = stamps?.some((s) => s.activityId === activity.id);
  if (stamped)
    return (
      <Link
        href={`/trips/${tripId}/passport`}
        className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-primary underline"
      >
        <Stamp aria-hidden className="size-4" />
        {t('stamped')}
      </Link>
    );
  const note = <OutboxNote tripId={tripId} target={activity.id} fn="stampPassport" />;
  if (!stampOpen(activity, now)) return note;
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        className="w-fit"
        disabled={busy || !stamps}
        onClick={() => void press()}
      >
        <Stamp aria-hidden className="size-4" />
        {source === 'compass' ? t('imHere') : t('wasHere')}
      </Button>
      {note}
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </div>
  );
}
