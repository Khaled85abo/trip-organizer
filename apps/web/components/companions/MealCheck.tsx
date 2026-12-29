'use client';

import { Check, MessageCircleWarning } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { hasNeeds, mealCheckOpen } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { useOutbox, useSendOrQueue } from '@/lib/offline/outbox';
import { errorKey } from '@/lib/parse/cloud';
import { mealChecksKey, useMealChecks } from '@/lib/parse/companions';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';

/**
 * The meal check (docs/plans/day-companions.md, section 2): after a meal, a
 * member with dietary needs answers one question, so *0 allergy incidents*
 * is measured instead of assumed. A problem reaches the organizers; the
 * kitchen sees only a count.
 */
export function MealCheck({
  tripId,
  activity,
  timeline,
  joined,
}: {
  tripId: string;
  activity: TimelineActivity;
  timeline: Timeline;
  joined: boolean;
}) {
  const show =
    activity.type === 'meal' && joined && hasNeeds(timeline.profile) && mealCheckOpen(activity);
  if (!show) return null;
  return <MealCheckCard tripId={tripId} activity={activity} memberId={timeline.me.memberId} />;
}

function MealCheckCard({
  tripId,
  activity,
  memberId,
}: {
  tripId: string;
  activity: TimelineActivity;
  memberId: string;
}) {
  const t = useTranslations('mealCheck');
  const te = useTranslations();
  const { data } = useMealChecks(tripId);
  const mine = data?.find((c) => c.activityId === activity.id && c.memberId === memberId);
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [wrong, setWrong] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);
  const waiting = useOutbox(tripId).some(
    (e) => e.write.fn === 'checkMeal' && e.write.target === activity.id && e.status === 'pending',
  );

  // Answered without signal: it waits in the outbox (docs/plans/offline.md, step 6).
  if (waiting)
    return (
      <section className="card flex flex-col gap-2 p-4 sm:p-5">
        <OutboxNote tripId={tripId} target={activity.id} fn="checkMeal" />
      </section>
    );

  if (mine && !editing) {
    return (
      <section className="card flex flex-col gap-2 p-4 sm:p-5">
        <Notice tone={mine.ok ? 'success' : 'info'}>
          {mine.ok ? t('thanksOk') : t('thanksWrong')}
        </Notice>
        <Button variant="ghost" className="w-fit" onClick={() => setEditing(true)}>
          {t('change')}
        </Button>
      </section>
    );
  }

  const submit = async (ok: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await sendOrQueue(
        'checkMeal',
        {
          tripId,
          activityId: activity.id,
          ok,
          ...(!ok && note.trim() ? { note: note.trim() } : {}),
        },
        tripId,
      );
      if (outcome === 'sent')
        await queryClient.invalidateQueries({ queryKey: mealChecksKey(tripId) });
      setEditing(false);
      setWrong(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="meal-check" className="card flex flex-col gap-3 p-4 sm:p-5">
      <h3 id="meal-check" className="text-xl font-extrabold text-text">
        {t('question')}
      </h3>
      <p className="text-text-muted">{t('hint')}</p>
      {wrong ? (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('noteLabel')}</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              rows={3}
              dir="auto"
              className="rounded-control bg-surface-sunken p-3 text-base"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void submit(false)} disabled={busy}>
              {t('send')}
            </Button>
            <Button variant="ghost" onClick={() => setWrong(false)}>
              {t('back')}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void submit(true)} disabled={busy}>
            <Check aria-hidden className="size-4" />
            {t('ok')}
          </Button>
          <Button variant="secondary" onClick={() => setWrong(true)} disabled={busy}>
            <MessageCircleWarning aria-hidden className="size-4" />
            {t('wrong')}
          </Button>
        </div>
      )}
      <OutboxNote tripId={tripId} target={activity.id} fn="checkMeal" />
      {error ? <Notice tone="danger">{te(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </section>
  );
}
