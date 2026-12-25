'use client';

import { Stamp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { stampOpen, type StampSource } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Link } from '@/i18n/navigation';
import { errorKey, useCloud } from '@/lib/parse/cloud';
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
  const stamp = useCloud('stampPassport', [passportKey]);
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
  if (!stampOpen(activity, now)) return null;
  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        className="w-fit"
        disabled={stamp.isPending || !stamps}
        onClick={() => stamp.mutate({ tripId, activityId: activity.id, source })}
      >
        <Stamp aria-hidden className="size-4" />
        {source === 'compass' ? t('imHere') : t('wasHere')}
      </Button>
      {stamp.error ? (
        <Notice tone="danger">{tr(errorKey(stamp.error) as 'errors.GENERIC')}</Notice>
      ) : null}
    </div>
  );
}
