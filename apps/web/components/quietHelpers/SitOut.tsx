'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Armchair, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { canSitOut } from '@trip-organizer/shared';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { useOutbox, useSendOrQueue } from '@/lib/offline/outbox';
import { errorKey } from '@/lib/parse/cloud';
import { timelineKey, type Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';

/**
 * Not today (docs/plans/quiet-helpers.md, section 2): a quiet line on a step
 * the member may sit out, alone or with the rest of the day, and the way back
 * in. Works without signal through the outbox. Only organizers read why.
 */
export function SitOut({
  timeline,
  point,
  laterThatDay,
}: {
  timeline: Timeline;
  point: Point;
  /** Something else is still to come for the member that day. */
  laterThatDay: boolean;
}) {
  const t = useTranslations('sitOut');
  const te = useTranslations();
  const tripId = timeline.trip.id;
  const { activity, skipped } = point;
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const [open, setOpen] = useState(false);
  const [restOfDay, setRestOfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const waiting = useOutbox(tripId).some(
    (e) => e.write.fn === 'skipStep' && e.write.target === activity.id && e.status === 'pending',
  );

  if (timeline.trip.status === 'archived' || !canSitOut(activity)) return null;
  if (!skipped && !point.joined) return null;
  if (waiting) return <OutboxNote tripId={tripId} target={activity.id} fn="skipStep" />;

  const send = async (skip: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const why = reason.trim();
      const outcome = await sendOrQueue(
        'skipStep',
        {
          tripId,
          activityId: activity.id,
          skip,
          ...(skip && restOfDay ? { restOfDay: true } : {}),
          ...(skip && why ? { reason: why } : {}),
        },
        tripId,
      );
      if (outcome === 'sent')
        await queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });
      setOpen(false);
      setReason('');
      setRestOfDay(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const problem = error ? (
    <Notice tone="danger">{te(errorKey(error) as 'errors.GENERIC')}</Notice>
  ) : null;

  if (skipped)
    return (
      <section className="card flex flex-col gap-3 p-4 sm:p-5">
        <Notice>{t('done')}</Notice>
        <Button
          variant="secondary"
          className="w-fit"
          onClick={() => void send(false)}
          disabled={busy}
        >
          <Undo2 aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('back')}
        </Button>
        <OutboxNote tripId={tripId} target={activity.id} fn="skipStep" />
        {problem}
      </section>
    );

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="ghost" onClick={() => setOpen(true)}>
        <Armchair aria-hidden className="size-4 text-text-muted" />
        {t('link')}
      </Button>
      <OutboxNote tripId={tripId} target={activity.id} fn="skipStep" />
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t('title')}
        description={t('body')}
        closeLabel={te('nav.close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button onClick={() => void send(true)} disabled={busy}>
              {t('confirm')}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {laterThatDay ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-semibold">{t('scopeLabel')}</legend>
              {(
                [
                  [false, t('scopeStep')],
                  [true, t('scopeDay')],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={String(value)}
                  className="flex min-h-12 items-center gap-3 rounded-control bg-surface-sunken px-3 py-2 font-medium"
                >
                  <input
                    type="radio"
                    name="sit-out-scope"
                    checked={restOfDay === value}
                    onChange={() => setRestOfDay(value)}
                    className="size-5 accent-primary"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          ) : null}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('reasonLabel')}</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              rows={2}
              dir="auto"
              className="rounded-control bg-surface-sunken p-3 text-base"
            />
          </label>
          {problem}
        </div>
      </Dialog>
    </div>
  );
}
