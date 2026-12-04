'use client';

import * as Popover from '@radix-ui/react-popover';
import { AnimatePresence, motion } from 'motion/react';
import {
  Ban,
  BellDot,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  LocateFixed,
  Sparkles,
} from 'lucide-react';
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
import { ActionPanel, useActionTitle } from '@/components/actions/ActionPanel';
import { FactLines, useActivityFacts } from '@/components/activity/ActivityFacts';
import { LiveStatusChip } from '@/components/activity/ActivityParts';
import { ModuleIcon } from '@/components/activity/ModuleIcon';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt, moduleTone } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link, useRouter } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useMarkSeen, useTimeline, type Timeline } from '@/lib/parse/timeline';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';
import { buildPoints, initialFocus, tripLevelOpen, type Point } from '@/lib/trip/points';

const IDLE_MS = 5_000;

export function JourneyScreen({ tripId, focus }: { tripId: string; focus?: string }) {
  const t = useTranslations('journey');
  const { data, isPending, error } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-[60dvh] rounded-card" />;
  if (error || !data) return <EmptyState title={t('loadError')} />;
  if (!data.activities.length) {
    return (
      <EmptyState
        illustration={<ModuleArt kind="binoculars" />}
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

/**
 * The member's trip as a path (docs/05-design-system.md#journey-view), drawn
 * after design/: a soft line down the middle with an illustrated bubble per
 * point; the point in focus moves aside, grows and glows, with its card next
 * to it. Future points are above, past points below. The DOM is an ordered
 * list in time order; Arrow Up/Down move between points.
 */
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
  const frame = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLLIElement>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const lastInteraction = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  // The path fills the screen down to its bottom edge, under the tab bar.
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(440, window.innerHeight - top)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  /** Centres a point in the view, inside the journey only (never the page). */
  const scrollToPoint = useCallback(
    (id: string, smooth: boolean) => {
      const box = scroller.current;
      const el = items.current.get(id);
      if (!box || !el) return;
      const delta =
        el.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        (box.clientHeight - el.offsetHeight) / 2;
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

  // The point crossing the middle of the view takes focus: a 2 px band is the observer's root.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const half = Math.round(box.clientHeight / 2);
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (!hit) return;
        const id = (hit.target as HTMLElement).dataset.id!;
        clearTimeout(settle.current);
        settle.current = setTimeout(() => setFocusedId(id), reduced ? 0 : 90);
      },
      { root: box, rootMargin: `-${half - 1}px 0px -${half - 1}px 0px`, threshold: 0 },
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

  const focusPoint = (id: string) => {
    interact();
    setFocusedId(id);
    scrollToPoint(id, true);
  };

  // Day markers go before each day's first point (below it, since the path climbs upward).
  const days = useMemo(() => {
    const out: { day: string; first: string; n: number; count: number }[] = [];
    for (const point of points) {
      const last = out.at(-1);
      if (last?.day === point.day) last.count++;
      else out.push({ day: point.day, first: point.activity.id, n: out.length + 1, count: 1 });
    }
    return out;
  }, [points]);
  const dayStarts = new Map(days.map((d) => [d.first, d]));
  const dayLabel = (day: string, style: 'short' | 'long') =>
    format.dateTime(new Date(`${day}T12:00:00Z`), {
      weekday: style === 'long' ? 'long' : 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });

  const onKey = (event: KeyboardEvent, index: number) => {
    const target =
      event.key === 'ArrowUp' ? index + 1 : event.key === 'ArrowDown' ? index - 1 : null;
    if (target === null) return;
    event.preventDefault();
    const point = points[target];
    if (!point) return;
    buttons.current.get(point.activity.id)?.focus({ preventScroll: true });
    focusPoint(point.activity.id);
  };

  const openCount = points.reduce((n, p) => n + p.open.length, 0) + tripLevelOpen(timeline).length;
  const firstOpen = points.find((p) => p.open.length);
  const focused = points.find((p) => p.activity.id === focusedId);
  const awayFromNow = autoTarget && focusedId !== autoTarget;
  const changes = timeline.changes.filter((c) => c.kind !== 'partner_status' || c.activityId);
  const titleOf = new Map(timeline.activities.map((a) => [a.id, pickText(a.title, locale)]));

  return (
    <div className="-mb-36 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {openCount ? (
          <Button
            onClick={() => {
              if (firstOpen) focusPoint(firstOpen.activity.id);
              else router.push(`/trips/${timeline.trip.id}/todo`);
            }}
          >
            <BellDot aria-hidden className="size-4" />
            {t('needsYou', { count: openCount })}
          </Button>
        ) : null}
        {changes.length ? (
          <Button
            variant="secondary"
            onClick={() => setWhatsNewOpen(true)}
            aria-label={t('whatsNew', { count: changes.length })}
          >
            <Sparkles aria-hidden className="size-4" />
            {t('whatsNewShort', { count: changes.length })}
          </Button>
        ) : null}
        <div className="ms-auto flex items-center gap-2">
          {awayFromNow ? (
            <IconButton
              floating
              label={t('jumpToNow')}
              icon={<LocateFixed className="size-5" />}
              onClick={() => focusPoint(autoTarget)}
            />
          ) : null}
          {focused ? (
            <DayPicker
              days={days}
              current={focused.day}
              label={(d) => dayLabel(d, 'short')}
              longLabel={(d, n) => t('dayMarker', { day: dayLabel(d, 'long'), n })}
              onPick={focusPoint}
            />
          ) : null}
        </div>
      </div>

      <div
        ref={frame}
        className="relative -mx-4 h-[calc(100dvh-15rem)] [container-type:size] [mask-image:linear-gradient(to_bottom,transparent,#000_7%,#000_86%,transparent)] sm:mx-0"
      >
        <motion.div
          layoutScroll
          ref={scroller}
          onScroll={interact}
          onPointerDown={interact}
          className="absolute inset-0 snap-y snap-mandatory overflow-y-auto overscroll-contain [scroll-padding-block:calc(50cqh-7.5rem)] [scrollbar-width:none]"
        >
          <ol
            aria-label={t('label')}
            className="relative mx-auto flex max-w-2xl flex-col-reverse py-[calc(50cqh-7.5rem)]"
          >
            <span
              aria-hidden
              className="journey-path absolute inset-y-0 start-1/2 w-[3px] -translate-x-1/2 rounded-pill rtl:translate-x-1/2"
            />
            {points.flatMap((point, index) => {
              const nodes = [];
              const day = dayStarts.get(point.activity.id);
              if (day && days.length > 1) {
                nodes.push(
                  <li
                    key={`day-${point.day}`}
                    className="relative flex h-14 items-center justify-center"
                  >
                    <h2 className="glass rounded-pill px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
                      {t('dayMarker', { day: dayLabel(point.day, 'long'), n: day.n })}
                    </h2>
                  </li>,
                );
              }
              const isFocused = point.activity.id === focusedId;
              const title = pickText(point.activity.title, locale);
              const time = point.activity.allDay
                ? t('allDayShort')
                : format.dateTime(new Date(point.activity.startAt), {
                    hour: 'numeric',
                    minute: '2-digit',
                    timeZone: tz,
                  });
              const muted = point.phase === 'past' || point.badge === 'cancelled';
              const button = (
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
                    state(point),
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  onFocus={() => {
                    if (!isFocused) focusPoint(point.activity.id);
                  }}
                  onKeyDown={(e) => onKey(e, index)}
                  onClick={() => {
                    if (isFocused)
                      router.push(`/trips/${timeline.trip.id}/activity/${point.activity.id}`);
                    else focusPoint(point.activity.id);
                  }}
                  className="group flex flex-col items-center gap-2 rounded-[2rem] outline-offset-4"
                >
                  <motion.span layout layoutId={`bubble-${point.activity.id}`} className="relative">
                    <Bubble
                      tone={moduleTone(point.activity.type, point.activity.config)}
                      active={isFocused && !muted}
                      muted={muted && !isFocused}
                      className={cx(
                        'transition-[width,height] duration-300',
                        isFocused ? 'size-32 sm:size-40' : 'size-20 sm:size-24',
                      )}
                    >
                      <ModuleArt type={point.activity.type} config={point.activity.config} />
                    </Bubble>
                    <PointBadge point={point} large={isFocused} />
                  </motion.span>
                  {isFocused ? (
                    <PhasePill point={point} />
                  ) : (
                    <span
                      className={cx(
                        'glass flex max-w-[min(18rem,80vw)] items-center gap-1.5 rounded-pill px-3.5 py-1.5 text-sm',
                        point.changed && 'ring-2 ring-accent/70',
                      )}
                    >
                      <span className="shrink-0 tabular-nums text-text-muted">{time}</span>
                      <span aria-hidden className="text-text-muted">
                        ·
                      </span>
                      <span
                        className={cx(
                          'truncate font-bold text-text',
                          point.activity.status === 'cancelled' && 'line-through decoration-2',
                        )}
                      >
                        {title}
                      </span>
                    </span>
                  )}
                </button>
              );
              nodes.push(
                <li
                  key={point.activity.id}
                  ref={(el) => {
                    if (el) items.current.set(point.activity.id, el);
                    else items.current.delete(point.activity.id);
                  }}
                  data-id={point.activity.id}
                  data-phase={point.phase}
                  className={cx('relative h-[15rem] snap-start', isFocused && 'z-20')}
                >
                  {isFocused && focused ? (
                    <div className="absolute inset-0 flex items-center gap-3 px-3 sm:gap-5 sm:px-4">
                      <div className="flex w-[38%] shrink-0 justify-center sm:w-[40%]">
                        {button}
                      </div>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                          key={point.activity.id}
                          initial={{ opacity: 0, x: 16, scale: 0.97 }}
                          animate={{ opacity: 1, x: 0, scale: 1 }}
                          exit={{ opacity: 0, transition: { duration: 0.12 } }}
                          className="min-w-0 flex-1"
                        >
                          <FocusCard point={focused} timeline={timeline} />
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  ) : (
                    <div className="journey-depth absolute inset-0 grid place-items-center">
                      {button}
                    </div>
                  )}
                </li>,
              );
              return nodes;
            })}
          </ol>
        </motion.div>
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
            <li key={c.id} className="card flex flex-col gap-0.5 px-4 py-3">
              <span className="font-semibold">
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

  function state(point: Point) {
    return stateLabel(point, t);
  }
}

/** A small marker on a bubble: something to do, done, closing soon, or cancelled. */
function PointBadge({ point, large }: { point: Point; large?: boolean }) {
  const t = useTranslations('journey');
  const position = large ? 'end-1 top-1' : 'end-0 top-0';
  if (point.badge === 'cancelled')
    return (
      <span
        className={cx(
          'absolute grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card',
          position,
        )}
      >
        <Ban aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'done')
    return (
      <span
        className={cx(
          'absolute grid size-7 place-items-center rounded-pill bg-success text-on-success shadow-card',
          position,
        )}
      >
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  if (point.badge === 'deadline')
    return (
      <span
        className={cx(
          'absolute grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card',
          position,
        )}
      >
        <Clock aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'action')
    return (
      <span
        aria-hidden
        className={cx('absolute flex size-5', position)}
        title={t('state.action', { count: point.open.length })}
      >
        <span className="bg-cta absolute inline-flex size-full animate-ping rounded-pill opacity-60" />
        <span className="bg-cta relative inline-flex size-5 rounded-pill ring-2 ring-surface-raised" />
      </span>
    );
  return null;
}

/** Under the point in focus: "Now", "Next · in 2 days", "Ended". */
function PhasePill({ point }: { point: Point }) {
  const t = useTranslations('journey');
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  if (point.activity.status === 'cancelled')
    return (
      <span className="rounded-pill bg-danger px-3.5 py-1.5 text-sm font-bold text-on-danger shadow-card">
        {t('cancelled')}
      </span>
    );
  if (point.phase === 'past')
    return (
      <span className="glass rounded-pill px-3.5 py-1.5 text-sm font-semibold text-text-muted">
        {t('ended')}
      </span>
    );
  return (
    <span className="bg-cta inline-flex items-center gap-1.5 rounded-pill px-4 py-1.5 text-sm font-extrabold text-on-cta">
      {point.phase === 'now' ? (
        <>
          <Check aria-hidden className="size-4" strokeWidth={3} />
          {t('nowShort')}
        </>
      ) : (
        format.relativeTime(new Date(point.activity.startAt), now)
      )}
    </span>
  );
}

/**
 * The focus card, after design/: the point's name, then the few facts that
 * matter to the member (their dish, their allergies, the time, the place),
 * and what still needs them, answered in a sheet without leaving the path.
 */
function FocusCard({ point, timeline }: { point: Point; timeline: Timeline }) {
  const t = useTranslations('journey');
  const locale = useLocale();
  const facts = useActivityFacts(point, timeline);
  const actionTitle = useActionTitle();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { activity } = point;
  const href = `/trips/${timeline.trip.id}/activity/${activity.id}`;
  const firstOpen = point.open[0];
  const title = pickText(activity.title, locale);

  return (
    <article className="card max-h-[15rem] overflow-hidden bg-surface-raised/92 p-4 shadow-raised sm:p-5">
      <Link
        href={href}
        className="flex items-start gap-2.5 rounded-control"
        aria-label={`${title}, ${t('allDetails')}`}
      >
        <ModuleIcon
          type={activity.type}
          config={activity.config}
          className="mt-0.5 size-6 shrink-0 text-accent"
        />
        <h3 className="min-w-0 flex-1 text-lg font-extrabold leading-snug text-text sm:text-xl">
          {title}
        </h3>
        <ChevronRight
          aria-hidden
          className="mt-1 size-5 shrink-0 text-text-muted rtl:-scale-x-100"
        />
      </Link>
      <div aria-hidden className="my-3 h-px bg-border" />
      <div className="flex flex-col gap-3">
        <LiveStatusChip status={activity.liveStatus} />
        <FactLines facts={facts} max={firstOpen ? 3 : 5} />
        {firstOpen && activity.status !== 'cancelled' ? (
          <Button size="md" className="w-full" onClick={() => setSheetOpen(true)}>
            {actionTitle(firstOpen, activity)}
          </Button>
        ) : null}
        {point.actions.length ? (
          // Stays mounted after the last answer, so the member sees it land.
          <Dialog
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            title={title}
            closeLabel={t('close')}
            size="lg"
          >
            <ActionPanel
              tripId={timeline.trip.id}
              point={point}
              profile={timeline.profile}
              timeZone={timeline.trip.timeZone}
            />
          </Dialog>
        ) : null}
      </div>
    </article>
  );
}

/** The date pill of design/: shows the day in focus and jumps to another. */
function DayPicker({
  days,
  current,
  label,
  longLabel,
  onPick,
}: {
  days: { day: string; first: string; n: number; count: number }[];
  current: string;
  label: (day: string) => string;
  longLabel: (day: string, n: number) => string;
  onPick: (pointId: string) => void;
}) {
  const t = useTranslations('journey');
  const [open, setOpen] = useState(false);
  const [triggerRef, container] = usePortalContainer();
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        ref={triggerRef}
        aria-label={t('pickDay', { day: label(current) })}
        className="glass inline-flex min-h-11 items-center gap-2 rounded-pill px-4 text-sm font-semibold text-text"
      >
        <CalendarDays aria-hidden className="size-4 text-primary" />
        {label(current)}
        <ChevronDown aria-hidden className="size-4 text-text-muted" />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 flex w-64 flex-col gap-1 rounded-card bg-surface-raised p-2 text-text shadow-raised"
        >
          {days.map((d) => (
            <button
              key={d.day}
              type="button"
              aria-current={d.day === current ? 'date' : undefined}
              onClick={() => {
                setOpen(false);
                onPick(d.first);
              }}
              className={cx(
                'flex min-h-11 items-center justify-between gap-3 rounded-control px-3 text-start text-sm',
                d.day === current
                  ? 'bg-primary-soft font-bold text-on-primary-soft'
                  : 'hover:bg-text/6',
              )}
            >
              <span>{longLabel(d.day, d.n)}</span>
              <span className="text-xs text-text-muted">{t('pointCount', { count: d.count })}</span>
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
