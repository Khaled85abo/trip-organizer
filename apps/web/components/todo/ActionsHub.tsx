'use client';

import { ChevronRight, ShieldCheck } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  actionProgress,
  deadlineUrgency,
  pickText,
  type DeadlineUrgency,
} from '@trip-organizer/shared';
import { ActionPanel } from '@/components/actions/ActionPanel';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { useTimeline, type Timeline, type TimelineActivity } from '@/lib/parse/timeline';
import { buildPoints, tripLevelOpen, type Point } from '@/lib/trip/points';
import { Celebration } from './Celebration';
import { ProgressRing } from './ProgressRing';

const urgencyTone: Record<DeadlineUrgency, BadgeTone> = {
  none: 'neutral',
  relaxed: 'neutral',
  soon: 'warning',
  urgent: 'danger',
  overdue: 'danger',
};

/** Trip-wide actions have no activity; they are shown with the trip as their "point". */
function tripPoint(timeline: Timeline): Point {
  const activity: TimelineActivity = {
    id: `trip-${timeline.trip.id}`,
    type: 'custom',
    title: timeline.trip.title,
    description: null,
    startAt: timeline.trip.startDate,
    endAt: null,
    allDay: true,
    location: null,
    participation: 'everyone',
    capacity: null,
    choiceDeadline: null,
    config: {},
    art: null,
    facilities: null,
    status: 'planned',
    liveStatus: null,
    updatedAt: timeline.trip.startDate,
  };
  const actions = timeline.actions.filter((a) => !a.activityId);
  const responses = new Map(timeline.responses.map((r) => [r.actionId, r]));
  return {
    activity,
    day: '',
    phase: 'future',
    actions,
    open: tripLevelOpen(timeline),
    responses,
    choice: null,
    pod: null,
    joined: true,
    skipped: false,
    changed: false,
    badge: null,
  };
}

/**
 * "My to-dos" (docs/04-features.md#actions-hub-my-to-dos-p2): every open
 * action in one list, deadlines colour-graded, a progress ring, and the
 * theme's celebration at 100 %.
 */
export function ActionsHub({ tripId }: { tripId: string }) {
  const t = useTranslations('todo');
  const tj = useTranslations('journey');
  const ta = useTranslations('actions');
  const locale = useLocale();
  const format = useFormatter();
  const { data, isPending } = useTimeline(tripId);
  const points = useMemo(() => (data ? buildPoints(data) : []), [data]);
  const [celebrate, setCelebrate] = useState(false);

  const consentDone = Boolean(data?.consent?.givenAt);
  // A step sat out asks nothing of the member, so it does not count here either.
  const progress = data
    ? actionProgress(
        data.actions.filter((a) => !a.activityId || !data.skips?.includes(a.activityId)),
        data.responses,
      )
    : { done: 0, total: 0 };
  const done = progress.done + (consentDone ? 1 : 0);
  const total = progress.total + 1;
  const complete = Boolean(data) && done === total;

  useEffect(() => {
    if (!complete) return;
    const key = `to-celebrated-${tripId}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    const frame = requestAnimationFrame(() => setCelebrate(true));
    return () => cancelAnimationFrame(frame);
  }, [complete, tripId]);

  if (isPending) return <Skeleton className="h-96" />;
  if (!data) return <EmptyState title={tj('loadError')} />;
  const trip = tripPoint(data);
  const open = points.filter((p) => p.open.length);

  return (
    <div className="flex flex-col gap-6">
      <Celebration play={celebrate} />
      <section className="card flex flex-wrap items-center gap-6 p-5">
        <ProgressRing done={done} total={total} label={t('progress', { done, total })} />
        <div className="flex-1">
          <h2 className="font-display text-2xl">{complete ? t('allDone') : t('title')}</h2>
          <p className="text-text-muted">
            {complete ? t('allDoneBody') : t('body', { count: total - done })}
          </p>
        </div>
      </section>

      <section className="card flex items-center gap-3 p-4">
        <ShieldCheck aria-hidden className="size-6 shrink-0 text-primary" />
        <div className="flex-1">
          <p className="font-semibold">{t('consentTitle')}</p>
          <p className="text-sm text-text-muted">
            {consentDone
              ? data.consent?.organizers
                ? t('consentShared')
                : t('consentNotShared')
              : t('consentMissing')}
          </p>
        </div>
        <Link
          href={`/trips/${tripId}/welcome?again=1`}
          className="inline-flex min-h-11 items-center font-medium text-primary"
        >
          {consentDone ? t('review') : t('start')}
        </Link>
      </section>

      {trip.actions.length ? (
        <section className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-xl">{t('forTheTrip')}</h2>
          <ActionPanel
            tripId={tripId}
            point={trip}
            profile={data.profile}
            timeZone={data.trip.timeZone}
          />
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl">{t('openTitle')}</h2>
        {open.length === 0 ? (
          <p className="text-text-muted">{t('nothingOpen')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {open.flatMap((point) =>
              point.open.map((action) => {
                const urgency = deadlineUrgency(action.deadline);
                const label =
                  action.source === 'organizer'
                    ? pickText(action.title, locale)
                    : action.moduleKey === 'rsvp'
                      ? ta('module.rsvp', { activity: pickText(point.activity.title, locale) })
                      : ta(`module.${(action.moduleKey ?? 'menu') as 'menu' | 'slot' | 'ack'}`);
                return (
                  <li key={action.id}>
                    <Link
                      href={`/trips/${tripId}?focus=${point.activity.id}`}
                      className="card flex items-center gap-3 p-4 hover:-translate-y-0.5"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary-soft text-on-primary-soft">
                        <ModuleIcon
                          type={point.activity.type}
                          config={point.activity.config}
                          className="size-5"
                        />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-semibold">{label}</span>
                        <span className="truncate text-sm text-text-muted">
                          {pickText(point.activity.title, locale)}
                        </span>
                      </span>
                      {action.deadline ? (
                        <Badge tone={urgencyTone[urgency]}>
                          {urgency === 'overdue'
                            ? t('overdue')
                            : t('by', {
                                when: format.dateTime(new Date(action.deadline), {
                                  weekday: 'short',
                                  day: 'numeric',
                                  month: 'short',
                                  hour: 'numeric',
                                  minute: '2-digit',
                                  timeZone: data.trip.timeZone,
                                }),
                              })}
                        </Badge>
                      ) : null}
                      <ChevronRight
                        aria-hidden
                        className="size-5 text-text-muted rtl:-scale-x-100"
                      />
                    </Link>
                  </li>
                );
              }),
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
