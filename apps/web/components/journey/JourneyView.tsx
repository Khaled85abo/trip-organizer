'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Ban, BellDot, Check, Clock, LocateFixed, Sparkles } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { pickText } from '@trip-organizer/shared';
import { ActionPanel } from '@/components/actions/ActionPanel';
import {
  ActivityTime,
  Countdown,
  Directions,
  LiveStatusChip,
  YourPart,
} from '@/components/activity/ActivityParts';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useMarkSeen, useTimeline, type Timeline } from '@/lib/parse/timeline';
import { buildPoints, initialFocus, tripLevelOpen, type Point } from '@/lib/trip/points';

/** Where the focus line sits, as a share of the view's height (docs/05-design-system.md#journey-view). */
const LINE = 0.4;
const IDLE_MS = 5_000;
/** Points snap their top edge to the line's height; the line itself crosses the row's middle (h-24 / 2). */
const ROW_HALF_PX = 48;

export function JourneyScreen({ tripId, focus }: { tripId: string; focus?: string }) {
  const t = useTranslations('journey');
  const { data, isPending, error } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-[60dvh]" />;
  if (error || !data) return <EmptyState title={t('loadError')} />;
  if (!data.activities.length) {
    return (
      <EmptyState
        title={t('emptyTitle')}
        body={data.me.isOrganizer ? t('emptyOrganizer') : t('emptyMember')}
      >
        {data.me.isOrganizer ? (
          <Button asChild>
            <Link href={`/trips/${tripId}/plan`}>{t('startPlanning')}</Link>
          </Button>
        ) : null}
      </EmptyState>
    );
  }
  return <JourneyView timeline={data} requested={focus} />;
}

function stateLabel(point: Point, t: ReturnType<typeof useTranslations<'journey'>>) {
  if (point.badge === 'cancelled') return t('state.cancelled');
  if (point.open.length) return t('state.action', { count: point.open.length });
  if (point.badge === 'done') return t('state.done');
  return '';
}

function JourneyView({ timeline, requested }: { timeline: Timeline; requested?: string }) {
  const t = useTranslations('journey');
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const now = useNow({ updateInterval: 60_000 });
  const reduced = useReducedMotionPreference();
  const markSeen = useMarkSeen(timeline.trip.id);
  const tz = timeline.trip.timeZone;

  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const startIndex = initialFocus(points);
  const [focusedId, setFocusedId] = useState<string>(
    points.find((p) => p.activity.id === requested)?.activity.id ?? points[startIndex]!.activity.id,
  );
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLLIElement>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const lastInteraction = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  /** Brings a point's top edge onto the focus line, inside the journey only (never the page). */
  const scrollToPoint = useCallback(
    (id: string, smooth: boolean) => {
      const box = scroller.current;
      const el = items.current.get(id);
      if (!box || !el) return;
      const delta =
        el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * LINE;
      box.scrollTo({
        top: box.scrollTop + delta,
        behavior: smooth && !reduced ? 'smooth' : 'auto',
      });
    },
    [reduced],
  );

  useLayoutEffect(() => {
    scrollToPoint(focusedId, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  // The point crossing the focus line takes focus. A thin band at the line is the observer's root.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (!hit) return;
        const id = (hit.target as HTMLElement).dataset.id!;
        clearTimeout(settle.current);
        settle.current = setTimeout(() => setFocusedId(id), reduced ? 0 : 90);
      },
      {
        root: box,
        // A 2 px band where the focus line crosses the rows.
        rootMargin: `-${Math.round(box.clientHeight * LINE + ROW_HALF_PX)}px 0px -${Math.max(0, Math.round(box.clientHeight * (1 - LINE) - ROW_HALF_PX - 2))}px 0px`,
        threshold: 0,
      },
    );
    for (const el of items.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, [points, reduced]);

  // Live: when the next activity starts, advance gently, only if the member has been idle.
  const autoTarget = points[startIndex]?.activity.id;
  const lastAuto = useRef(autoTarget);
  useEffect(() => {
    if (!autoTarget || autoTarget === lastAuto.current) return;
    lastAuto.current = autoTarget;
    if (reduced || Date.now() - lastInteraction.current < IDLE_MS) return;
    scrollToPoint(autoTarget, true);
  }, [autoTarget, reduced, scrollToPoint]);

  // Leaving the view counts as having seen what changed.
  useEffect(() => {
    const memberId = timeline.me.memberId;
    return () => void markSeen(memberId);
  }, [markSeen, timeline.me.memberId]);

  const interact = useCallback(() => {
    lastInteraction.current = Date.now();
  }, []);

  // Day markers go before each day's first point (below it, since the path climbs upward).
  const dayStarts = useMemo(() => {
    const starts = new Map<string, number>();
    let last = '';
    for (const point of points) {
      if (point.day === last) continue;
      last = point.day;
      starts.set(point.activity.id, starts.size + 1);
    }
    return starts;
  }, [points]);

  const onKey = (event: KeyboardEvent, index: number) => {
    const target =
      event.key === 'ArrowUp' ? index + 1 : event.key === 'ArrowDown' ? index - 1 : null;
    if (target === null) return;
    event.preventDefault();
    const point = points[target];
    if (!point) return;
    buttons.current.get(point.activity.id)?.focus({ preventScroll: true });
    setFocusedId(point.activity.id);
    scrollToPoint(point.activity.id, true);
  };

  const openCount = points.reduce((n, p) => n + p.open.length, 0) + tripLevelOpen(timeline).length;
  const firstOpen = points.find((p) => p.open.length);
  const focused = points.find((p) => p.activity.id === focusedId);
  const awayFromNow = autoTarget && focusedId !== autoTarget;
  const changes = timeline.changes.filter((c) => c.kind !== 'partner_status' || c.activityId);
  const titleOf = new Map(timeline.activities.map((a) => [a.id, pickText(a.title, locale)]));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {openCount ? (
          <Button
            variant="primary"
            onClick={() => {
              if (firstOpen) {
                setFocusedId(firstOpen.activity.id);
                scrollToPoint(firstOpen.activity.id, true);
              } else router.push(`/trips/${timeline.trip.id}/todo`);
            }}
          >
            <BellDot aria-hidden className="size-4" />
            {t('needsYou', { count: openCount })}
          </Button>
        ) : null}
        {changes.length ? (
          <Button variant="secondary" onClick={() => setWhatsNewOpen(true)}>
            <Sparkles aria-hidden className="size-4" />
            {t('whatsNew', { count: changes.length })}
          </Button>
        ) : null}
        {awayFromNow ? (
          <Button
            variant="ghost"
            className="ms-auto"
            onClick={() => scrollToPoint(autoTarget, true)}
          >
            <LocateFixed aria-hidden className="size-4" />
            {t('jumpToNow')}
          </Button>
        ) : null}
      </div>

      <div className="relative h-[min(74dvh,48rem)] min-h-[28rem] overflow-hidden rounded-card [container-type:size]">
        <div
          aria-hidden
          className="journey-focus-line pointer-events-none absolute inset-x-0 z-0"
          style={{ top: `calc(${LINE * 100}% + ${ROW_HALF_PX}px)` }}
        />
        <div
          ref={scroller}
          onScroll={interact}
          onPointerDown={interact}
          className="absolute inset-0 z-[1] snap-y snap-mandatory overflow-y-auto overscroll-contain scroll-pt-[40cqh]"
        >
          <ol
            aria-label={t('label')}
            className="relative flex flex-col-reverse pb-[calc(60cqh-6rem)] pt-[40cqh]"
          >
            <span
              aria-hidden
              className="journey-path absolute inset-y-0 start-[6rem] w-1 -translate-x-1/2 rtl:translate-x-1/2"
            />
            {points.flatMap((point, index) => {
              const nodes = [];
              const dayNumber = dayStarts.get(point.activity.id);
              if (dayNumber) {
                nodes.push(
                  <li
                    key={`day-${point.day}`}
                    className="snap-align-none relative flex h-10 items-center ps-[7.5rem]"
                  >
                    <h2 className="rounded-pill bg-surface px-3 py-1 text-xs font-semibold uppercase tracking-wide text-text-muted shadow-card">
                      {t('dayMarker', {
                        day: format.dateTime(new Date(`${point.day}T12:00:00Z`), {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'short',
                          timeZone: 'UTC',
                        }),
                        n: dayNumber,
                      })}
                    </h2>
                  </li>,
                );
              }
              const isFocused = point.activity.id === focusedId;
              const title = pickText(point.activity.title, locale);
              const state = stateLabel(point, t);
              nodes.push(
                <li
                  key={point.activity.id}
                  ref={(el) => {
                    if (el) items.current.set(point.activity.id, el);
                    else items.current.delete(point.activity.id);
                  }}
                  data-id={point.activity.id}
                  data-phase={point.phase}
                  className={cx('relative h-24 snap-start', isFocused && 'z-20')}
                >
                  <div className="journey-row grid h-24 grid-cols-[4.5rem_3rem_1fr] items-center gap-0 pe-2">
                    <span
                      className={cx(
                        'text-end text-sm tabular-nums',
                        isFocused ? 'font-bold text-text' : 'text-text-muted',
                      )}
                    >
                      {point.activity.allDay
                        ? t('allDayShort')
                        : format.dateTime(new Date(point.activity.startAt), {
                            hour: 'numeric',
                            minute: '2-digit',
                            timeZone: tz,
                          })}
                    </span>
                    <span className="flex justify-center">
                      <span
                        data-focused={isFocused || undefined}
                        data-phase={point.phase}
                        className={cx(
                          'journey-node grid place-items-center rounded-pill transition-[width,height,background-color] duration-300',
                          isFocused
                            ? 'size-11 bg-accent text-on-accent shadow-raised'
                            : 'size-8 bg-surface-raised text-primary shadow-card',
                          point.phase === 'past' && !isFocused && 'opacity-70',
                        )}
                      >
                        <ModuleIcon
                          type={point.activity.type}
                          config={point.activity.config}
                          className={isFocused ? 'size-5' : 'size-4'}
                        />
                      </span>
                    </span>
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) buttons.current.set(point.activity.id, el);
                        else buttons.current.delete(point.activity.id);
                      }}
                      aria-current={isFocused ? 'step' : undefined}
                      aria-label={[
                        title,
                        point.activity.allDay
                          ? t('allDay')
                          : format.dateTime(new Date(point.activity.startAt), {
                              weekday: 'long',
                              hour: 'numeric',
                              minute: '2-digit',
                              timeZone: tz,
                            }),
                        state,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                      onFocus={() => {
                        if (!isFocused) {
                          setFocusedId(point.activity.id);
                          scrollToPoint(point.activity.id, true);
                        }
                      }}
                      onKeyDown={(e) => onKey(e, index)}
                      onClick={() => {
                        interact();
                        if (isFocused)
                          router.push(`/trips/${timeline.trip.id}/activity/${point.activity.id}`);
                        else {
                          setFocusedId(point.activity.id);
                          scrollToPoint(point.activity.id, true);
                        }
                      }}
                      className={cx(
                        'flex min-h-11 min-w-0 items-center gap-2 rounded-control px-2 py-1 text-start',
                        isFocused && 'bg-background/85 shadow-card',
                        point.changed && 'ring-2 ring-accent/70',
                        point.activity.status === 'cancelled' && 'line-through decoration-2',
                      )}
                    >
                      <span
                        className={cx(
                          'min-w-0 flex-1 truncate',
                          isFocused ? 'font-display text-xl text-text' : 'font-medium text-text',
                        )}
                      >
                        {title}
                      </span>
                      <PointBadge point={point} />
                    </button>
                  </div>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {isFocused && focused ? (
                      <motion.div
                        key={point.activity.id}
                        initial={{ opacity: 0, y: -8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        className="absolute inset-x-0 top-full ps-[4.5rem] pe-1"
                      >
                        <FocusCard point={focused} timeline={timeline} />
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </li>,
              );
              return nodes;
            })}
          </ol>
        </div>
      </div>

      <Dialog
        open={whatsNewOpen}
        onOpenChange={(open) => {
          setWhatsNewOpen(open);
          if (!open) void markSeen(timeline.me.memberId);
        }}
        title={t('whatsNewTitle')}
        closeLabel={t('gotIt')}
        footer={
          <Button onClick={() => setWhatsNewOpen(false)}>
            <Check aria-hidden className="size-4" />
            {t('gotIt')}
          </Button>
        }
      >
        <ul className="flex flex-col gap-3">
          {changes.map((c) => (
            <li
              key={c.id}
              className="flex flex-col gap-0.5 rounded-control bg-surface-sunken px-3 py-2"
            >
              <span className="font-medium">
                {t(
                  `changes.${(['created', 'updated', 'deleted', 'cancelled', 'partner_status'].includes(c.kind) ? c.kind : 'updated') as 'updated'}`,
                  {
                    activity: (c.activityId && titleOf.get(c.activityId)) || t('anActivity'),
                  },
                )}
              </span>
              {c.fields.length && c.kind === 'updated' ? (
                <span className="text-sm text-text-muted">
                  {c.fields
                    .filter((f) => ['startAt', 'endAt', 'location', 'title', 'config'].includes(f))
                    .map((f) => t(`fields.${f as 'startAt'}`))
                    .join(', ')}
                </span>
              ) : null}
              <span className="text-xs text-text-muted">
                {[c.actorName, format.relativeTime(new Date(c.at), now)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}

function PointBadge({ point }: { point: Point }) {
  const t = useTranslations('journey');
  if (point.badge === 'cancelled')
    return <Ban aria-hidden className="size-4 shrink-0 text-danger" />;
  if (point.badge === 'done')
    return <Check aria-hidden className="size-5 shrink-0 text-success" strokeWidth={3} />;
  if (point.badge === 'deadline')
    return <Clock aria-hidden className="size-4 shrink-0 text-danger" />;
  if (point.badge === 'action')
    return (
      <span
        aria-hidden
        className="relative flex size-3 shrink-0"
        title={t('state.action', { count: point.open.length })}
      >
        <span className="absolute inline-flex size-full animate-ping rounded-pill bg-accent opacity-60" />
        <span className="relative inline-flex size-3 rounded-pill bg-accent" />
      </span>
    );
  return null;
}

/**
 * The focus card (docs/04-features.md#journey-view-p2--p3): the member's own
 * situation first, then anything to do, inline, then the place.
 */
function FocusCard({ point, timeline }: { point: Point; timeline: Timeline }) {
  const t = useTranslations('journey');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const { activity } = point;
  return (
    <article className="card flex max-h-[calc(60cqh-6.5rem)] flex-col gap-3 overflow-y-auto overscroll-contain bg-surface-raised p-4 shadow-raised">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="font-medium">
          <ActivityTime activity={activity} timeZone={timeline.trip.timeZone} />
        </span>
        <Countdown activity={activity} />
      </div>
      <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
        {tm(`${activity.type}.name`)}
      </p>
      <LiveStatusChip status={activity.liveStatus} />
      <YourPart point={point} timeline={timeline} />
      <ActionPanel
        tripId={timeline.trip.id}
        point={point}
        profile={timeline.profile}
        timeZone={timeline.trip.timeZone}
      />
      {activity.description ? (
        <p className="text-sm leading-relaxed">{pickText(activity.description, locale)}</p>
      ) : null}
      <Directions location={activity.location} />
      <Link
        href={`/trips/${timeline.trip.id}/activity/${activity.id}`}
        className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t('allDetails')}
      </Link>
    </article>
  );
}
