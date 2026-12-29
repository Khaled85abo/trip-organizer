'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { canKeepMeal, mealConfigSchema } from '@trip-organizer/shared';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { Switch } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useOutbox, useSendOrQueue } from '@/lib/offline/outbox';
import { errorKey } from '@/lib/parse/cloud';
import { mealKeepsKey, useMealKeeps } from '@/lib/parse/sharedMoments';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';

/**
 * Keep my meal for later (docs/plans/shared-moments.md, section 4), where the
 * organizers offer it: one switch, for whoever fasts or arrives late. The
 * kitchen and the organizers get a number, never who or why.
 */
export function KeepMeal({ timeline, point }: { timeline: Timeline; point: Point }) {
  const { activity } = point;
  const offered =
    activity.type === 'meal' &&
    mealConfigSchema.safeParse(activity.config).data?.keepForLater === true;
  if (!offered || !point.joined || point.skipped || !canKeepMeal(activity)) return null;
  if (timeline.trip.status === 'archived') return null;
  return <KeepMealSwitch tripId={timeline.trip.id} activityId={activity.id} />;
}

function KeepMealSwitch({ tripId, activityId }: { tripId: string; activityId: string }) {
  const t = useTranslations('keepMeal');
  const te = useTranslations();
  const { data } = useMealKeeps(tripId, true);
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const waiting = useOutbox(tripId).findLast(
    (e) => e.write.fn === 'keepMeal' && e.write.target === activityId && e.status === 'pending',
  );
  const kept = waiting ? waiting.write.params.keep === true : Boolean(data?.includes(activityId));

  const send = async (keep: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await sendOrQueue('keepMeal', { activityId, keep }, tripId);
      if (outcome === 'sent')
        await queryClient.invalidateQueries({ queryKey: mealKeepsKey(tripId) });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card flex flex-col gap-3 p-4 sm:p-5">
      <Switch
        label={t('title')}
        description={t('hint')}
        checked={kept}
        disabled={busy || !data}
        onChange={(keep) => void send(keep)}
      />
      <OutboxNote tripId={tripId} target={activityId} fn="keepMeal" />
      {error ? <Notice tone="danger">{te(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </section>
  );
}
