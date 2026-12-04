'use client';

import { ArrowLeft, FileText, Pencil } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { pickText } from '@trip-organizer/shared';
import { ActionPanel } from '@/components/actions/ActionPanel';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { useTimeline } from '@/lib/parse/timeline';
import { buildPoints } from '@/lib/trip/points';
import {
  ActivityTime,
  Countdown,
  Directions,
  LiveStatusChip,
  ModuleContent,
  YourPart,
} from './ActivityParts';
import { ModuleIcon } from './ModuleIcon';
import { PodBoard } from './PodBoard';

/** The full view of one activity: everything in the focus card, and the module's own content. */
export function ActivityScreen({ tripId, activityId }: { tripId: string; activityId: string }) {
  const t = useTranslations('journey');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const { data, isPending } = useTimeline(tripId);
  const point = useMemo(
    () => (data ? buildPoints(data).find((p) => p.activity.id === activityId) : undefined),
    [data, activityId],
  );
  if (isPending) return <Skeleton className="h-96" />;
  if (!data || !point) return <EmptyState title={t('activityMissing')} />;
  const { activity } = point;

  return (
    <article className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/trips/${tripId}?focus=${activity.id}`}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
          {t('backToJourney')}
        </Link>
        {data.me.isOrganizer ? (
          <div className="flex gap-2">
            <Button asChild variant="ghost">
              <Link href={`/trips/${tripId}/plan`}>
                <Pencil aria-hidden className="size-4" />
                {t('editInPlan')}
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href={`/trips/${tripId}/report/${activity.id}`}>
                <FileText aria-hidden className="size-4" />
                {t('report')}
              </Link>
            </Button>
          </div>
        ) : null}
      </div>
      <header className="card flex flex-col gap-3 p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-pill bg-accent text-on-accent">
            <ModuleIcon type={activity.type} config={activity.config} className="size-6" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              {tm(`${activity.type}.name`)}
            </p>
            <h2 className="font-display text-3xl">{pickText(activity.title, locale)}</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">
            <ActivityTime activity={activity} timeZone={data.trip.timeZone} withDate />
          </span>
          <Countdown activity={activity} />
        </div>
        <LiveStatusChip status={activity.liveStatus} />
        <YourPart point={point} timeline={data} />
      </header>
      {point.actions.length ? (
        <section className="card p-5">
          <ActionPanel
            tripId={tripId}
            point={point}
            profile={data.profile}
            timeZone={data.trip.timeZone}
          />
        </section>
      ) : null}
      <section className="card flex flex-col gap-4 p-5">
        {activity.description ? (
          <p className="leading-relaxed">{pickText(activity.description, locale)}</p>
        ) : null}
        <ModuleContent activity={activity} />
        <Directions location={activity.location} />
      </section>
      {activity.type === 'free_time' && point.joined ? (
        <section className="card p-5">
          <PodBoard activity={activity} timeline={data} />
        </section>
      ) : null}
    </article>
  );
}
