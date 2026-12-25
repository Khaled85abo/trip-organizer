'use client';

import { Check, MessageCircleWarning } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { hasNeeds, mealCheckOpen } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { errorKey, useCloud } from '@/lib/parse/cloud';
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
  const send = useCloud('checkMeal', [mealChecksKey(tripId)]);
  const [wrong, setWrong] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(false);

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

  const submit = (ok: boolean) =>
    send.mutate(
      { tripId, activityId: activity.id, ok, ...(!ok && note.trim() ? { note: note.trim() } : {}) },
      { onSuccess: () => (setEditing(false), setWrong(false)) },
    );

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
            <Button onClick={() => submit(false)} disabled={send.isPending}>
              {t('send')}
            </Button>
            <Button variant="ghost" onClick={() => setWrong(false)}>
              {t('back')}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => submit(true)} disabled={send.isPending}>
            <Check aria-hidden className="size-4" />
            {t('ok')}
          </Button>
          <Button variant="secondary" onClick={() => setWrong(true)} disabled={send.isPending}>
            <MessageCircleWarning aria-hidden className="size-4" />
            {t('wrong')}
          </Button>
        </div>
      )}
      {send.error ? (
        <Notice tone="danger">{te(errorKey(send.error) as 'errors.GENERIC')}</Notice>
      ) : null}
    </section>
  );
}
