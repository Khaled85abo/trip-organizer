'use client';

import { useNow, useTranslations } from 'next-intl';
import {
  changedParts,
  suggestsConfirm,
  changeDeadline,
  type StepFacts,
} from '@trip-organizer/shared';
import { ChangeFacts } from '@/components/actions/ChangeFacts';
import { Switch } from '@/components/ui/Field';
import { useTimeline } from '@/lib/parse/timeline';

/**
 * What members will read about the change being made, and whether everyone is
 * asked to confirm it (docs/plans/close-at-hand.md, section 2). Nothing while
 * the trip is a draft, when nothing they would miss has changed, or once the
 * step is over.
 */
export function ConfirmChange({
  tripId,
  activityId,
  was,
  now,
  checked,
  onChange,
}: {
  tripId: string;
  activityId: string;
  was: StepFacts;
  now: StepFacts;
  checked: boolean;
  onChange: (ask: boolean) => void;
}) {
  const t = useTranslations('plan.confirm');
  const at = useNow({ updateInterval: 60_000 });
  const { data } = useTimeline(tripId);
  if (!data || data.trip.status === 'draft') return null;
  if (!changedParts(was, now).length || !changeDeadline(was, now, at)) return null;
  // A change still waiting for confirms is replaced by this one: everyone is asked again.
  const waiting = data.actions.some(
    (a) => a.activityId === activityId && a.moduleKey === 'change' && !a.closedAt,
  );
  return (
    <section
      aria-labelledby="confirm-change"
      className="flex flex-col gap-4 rounded-card bg-primary-soft/50 p-4 ring-1 ring-inset ring-border/70 sm:p-5"
    >
      <h3 id="confirm-change" className="font-semibold">
        {t('title')}
      </h3>
      <ChangeFacts was={was} now={now} timeZone={data.trip.timeZone} />
      <Switch
        label={t('ask')}
        description={
          waiting ? t('again') : suggestsConfirm(was, now, at) ? t('suggested') : t('hint')
        }
        checked={waiting || checked}
        disabled={waiting}
        onChange={onChange}
      />
    </section>
  );
}
