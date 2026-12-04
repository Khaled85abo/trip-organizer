'use client';

import * as Popover from '@radix-ui/react-popover';
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from 'motion/react';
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
  type ReactNode,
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
/** After the last scroll event, the path settles on the nearest point. */
const SETTLE_MS = 140;
/** A point far from the middle is drawn at this share of its focused size. */
const SMALL = 0.62;

/** Where a point sits on the path, measured by the view; read by its motion. */
interface Row {
  li: HTMLLIElement;
  spacer: HTMLDivElement;
  bubble: HTMLSpanElement;
  /** Middle of the row, in the scroller's content coordinates. */
  center: MotionValue<number>;
  height: MotionValue<number>;
  /** How far the bubble moves sideways when in focus (signed: RTL moves right). */
  shift: MotionValue<number>;
  /** The bubble's full size, before it is scaled down. */
  size: MotionValue<number>;
}

interface Track {
  scrollTop: MotionValue<number>;
  viewHeight: MotionValue<number>;
  reduced: boolean;
  register: (id: string, row: Row) => () => void;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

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
  const list = useRef<HTMLOListElement>(null);
  const rows = useRef(new Map<string, Row>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const lastInteraction = useRef(0);
  const focusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const glide = useRef<AnimationPlaybackControls | null>(null);
  const touching = useRef(false);
  const scrollTop = useMotionValue(0);
  const viewHeight = useMotionValue(0);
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

  /** Reads where every point sits; the points' motion follows the scroll from there. */
  const measure = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    viewHeight.set(box.clientHeight);
    scrollTop.set(box.scrollTop);
    const origin = box.getBoundingClientRect().top - box.scrollTop;
    for (const row of rows.current.values()) {
      const rect = row.li.getBoundingClientRect();
      row.center.set(rect.top - origin + rect.height / 2);
      row.height.set(rect.height);
      // Offsets, not rects: the depth effect scales the row, the layout does not.
      const overlay = row.spacer.offsetParent as HTMLElement | null;
      if (overlay)
        row.shift.set(row.spacer.offsetLeft + row.spacer.offsetWidth / 2 - overlay.clientWidth / 2);
      row.size.set(row.bubble.offsetHeight);
    }
  }, [scrollTop, viewHeight]);

  const register = useCallback((id: string, row: Row) => {
    rows.current.set(id, row);
    return () => {
      if (rows.current.get(id) === row) rows.current.delete(id);
    };
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, points]);

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(box);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, [measure]);

  const stopGlide = useCallback(() => {
    glide.current?.stop();
    glide.current = null;
  }, []);

  /**
   * Scrolls the path to a position on a soft spring, so a point glides into
   * focus instead of snapping (the browser's smooth scroll and scroll snap
   * are quick and cannot be tuned). Instant under reduced motion.
   */
  const glideTo = useCallback(
    (top: number, smooth: boolean) => {
      const box = scroller.current;
      if (!box) return;
      stopGlide();
      const target = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, top));
      const distance = Math.abs(target - box.scrollTop);
      if (distance < 1) return;
      if (!smooth || reduced) {
        box.scrollTop = target;
        scrollTop.set(box.scrollTop);
        return;
      }
      const controls = animate(box.scrollTop, target, {
        type: 'spring',
        bounce: 0,
        visualDuration: Math.min(0.85, 0.42 + distance / 2400),
        onUpdate: (v) => {
          box.scrollTop = v;
        },
        onComplete: () => {
          if (glide.current === controls) glide.current = null;
        },
      });
      glide.current = controls;
    },
    [reduced, scrollTop, stopGlide],
  );

  /** How far a point is from the middle of the view (positive: below it). */
  const offsetFromMiddle = useCallback((id: string) => {
    const box = scroller.current;
    const el = rows.current.get(id)?.li;
    if (!box || !el) return null;
    const rect = el.getBoundingClientRect();
    return rect.top + rect.height / 2 - (box.getBoundingClientRect().top + box.clientHeight / 2);
  }, []);

  /** Centres a point in the view, inside the journey only (never the page). */
  const scrollToPoint = useCallback(
    (id: string, smooth: boolean) => {
      const box = scroller.current;
      const delta = offsetFromMiddle(id);
      if (!box || delta === null) return;
      glideTo(box.scrollTop + delta, smooth);
    },
    [glideTo, offsetFromMiddle],
  );

  /** When the member stops scrolling, the nearest point glides to the middle. */
  const settle = useCallback(() => {
    if (touching.current || glide.current) return;
    let nearest: string | null = null;
    let best = Infinity;
    for (const id of rows.current.keys()) {
      const d = offsetFromMiddle(id);
      if (d !== null && Math.abs(d) < Math.abs(best)) {
        best = d;
        nearest = id;
      }
    }
    if (nearest) scrollToPoint(nearest, true);
  }, [offsetFromMiddle, scrollToPoint]);

  useLayoutEffect(() => {
    scrollToPoint(focusedId, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  useEffect(
    () => () => {
      stopGlide();
      clearTimeout(settleTimer.current);
      clearTimeout(focusTimer.current);
    },
    [stopGlide],
  );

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
        clearTimeout(focusTimer.current);
        focusTimer.current = setTimeout(() => setFocusedId(id), reduced ? 0 : 60);
      },
      { root: box, rootMargin: `-${half - 1}px 0px -${half - 1}px 0px`, threshold: 0 },
    );
    for (const row of rows.current.values()) observer.observe(row.li);
    return () => observer.disconnect();
  }, [points, reduced]);

  const interact = useCallback(() => {
    lastInteraction.current = Date.now();
  }, []);

  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    scrollTop.set(box.scrollTop);
    if (glide.current) return;
    interact();
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(settle, SETTLE_MS);
  };

  /** The member takes over: stop any glide and wait for them to let go. */
  const takeOver = () => {
    interact();
    stopGlide();
  };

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
  const focusedIndex = points.findIndex((p) => p.activity.id === focusedId);
  const focused = points[focusedIndex];
  const track: Track = { scrollTop, viewHeight, reduced, register };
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
        <div
          ref={scroller}
          onScroll={onScroll}
          onPointerDown={takeOver}
          onWheel={takeOver}
          onTouchStart={() => {
            touching.current = true;
            takeOver();
          }}
          onTouchEnd={() => {
            touching.current = false;
            clearTimeout(settleTimer.current);
            settleTimer.current = setTimeout(settle, SETTLE_MS);
          }}
          onTouchCancel={() => {
            touching.current = false;
          }}
          className="absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-width:none]"
        >
          <ol
            ref={list}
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
              nodes.push(
                <JourneyPoint
                  key={point.activity.id}
                  point={point}
                  focused={isFocused}
                  track={track}
                  buttonRef={(el) => {
                    if (el) buttons.current.set(point.activity.id, el);
                    else buttons.current.delete(point.activity.id);
                  }}
                  label={[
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
                  caption={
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
                  }
                  card={
                    // The neighbours' cards are ready before they arrive, so nothing pops in.
                    Math.abs(index - focusedIndex) <= 1 ? (
                      <FocusCard point={point} timeline={timeline} />
                    ) : null
                  }
                />,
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

/**
 * One point on the path. Everything about how it looks in focus (moving
 * aside, growing, its card fading in, the caption giving way to "Now" or
 * "in 2 days") follows one number: how close the point is to the middle of
 * the view. So the bubbles glide with the member's finger and never jump
 * when the focus changes hands. Under reduced motion the number is simply
 * 1 for the point in focus and 0 for the others.
 */
function JourneyPoint({
  point,
  focused,
  track,
  buttonRef,
  label,
  caption,
  card,
  onFocus,
  onKeyDown,
  onClick,
}: {
  point: Point;
  focused: boolean;
  track: Track;
  buttonRef: (el: HTMLButtonElement | null) => void;
  label: string;
  caption: ReactNode;
  card: ReactNode;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onClick: () => void;
}) {
  const li = useRef<HTMLLIElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  // Far away until measured, so nothing starts out of place.
  const center = useMotionValue(-1e6);
  const height = useMotionValue(240);
  const shift = useMotionValue(0);
  const size = useMotionValue(128);
  const focusValue = useMotionValue(focused ? 1 : 0);
  const { register, scrollTop, viewHeight, reduced } = track;
  const id = point.activity.id;

  useEffect(() => {
    focusValue.set(focused ? 1 : 0);
  }, [focused, focusValue]);

  useLayoutEffect(() => {
    if (!li.current || !spacer.current || !bubble.current) return;
    return register(id, {
      li: li.current,
      spacer: spacer.current,
      bubble: bubble.current,
      center,
      height,
      shift,
      size,
    });
  }, [id, register, center, height, shift, size]);

  const progress = useTransform(
    [scrollTop, viewHeight, center, height, focusValue],
    ([top, view, middle, rowHeight, inFocus]: number[]) => {
      if (reduced || !view) return inFocus!;
      const t = clamp01(1 - Math.abs(top! + view / 2 - middle!) / rowHeight!);
      return t * t * (3 - 2 * t);
    },
  );
  const x = useTransform([progress, shift], ([p, s]: number[]) => p! * s!);
  const scale = useTransform(progress, (p) => SMALL + (1 - SMALL) * p);
  const unscale = useTransform(scale, (s) => 1 / s);
  // The caption stays tucked under the bubble as it grows and shrinks.
  const captionY = useTransform([scale, size], ([s, z]: number[]) => (-z! * (1 - s!)) / 2);
  const captionOpacity = useTransform(progress, [0, 0.4], [1, 0]);
  const phaseOpacity = useTransform(progress, [0.6, 1], [0, 1]);
  const cardOpacity = useTransform(progress, [0.55, 0.95], [0, 1]);
  const cardScale = useTransform(progress, [0.5, 1], [0.94, 1]);
  // The card slides in from the side away from the bubble.
  const cardX = useTransform(
    [progress, shift],
    ([p, s]: number[]) => (1 - p!) * -Math.sign(s!) * 32,
  );

  // Depth: points towards the edges of the view recede, smaller and fainter.
  const depth = useTransform(
    [scrollTop, viewHeight, center, height],
    ([top, view, middle, rowHeight]: number[]) => {
      if (reduced || !view) return 0;
      const reach = (view + rowHeight!) / 2;
      return clamp01((Math.abs(top! + view / 2 - middle!) - 0.3 * reach) / (0.7 * reach));
    },
  );
  const depthOpacity = useTransform(depth, (d) => 1 - 0.4 * d);
  const depthScale = useTransform(depth, (d) => 1 - 0.12 * d);

  const muted = point.phase === 'past' || point.badge === 'cancelled';
  return (
    <li
      ref={li}
      data-id={id}
      data-phase={point.phase}
      className={cx('relative h-[15rem]', focused && 'z-20')}
    >
      <motion.div
        style={{ opacity: depthOpacity, scale: depthScale }}
        className="absolute inset-0"
      >
        <div className="absolute inset-0 grid place-items-center">
          <motion.button
            type="button"
            ref={buttonRef}
            style={{ x }}
            aria-current={focused ? 'step' : undefined}
            aria-label={label}
            onFocus={onFocus}
            onKeyDown={onKeyDown}
            onClick={onClick}
            className="group flex flex-col items-center gap-2 rounded-[2rem] outline-offset-4"
          >
            <motion.span ref={bubble} style={{ scale }} className="relative">
              <Bubble
                tone={moduleTone(point.activity.type, point.activity.config)}
                active={focused && !muted}
                muted={muted && !focused}
                className="size-32 sm:size-40"
              >
                <ModuleArt type={point.activity.type} config={point.activity.config} />
              </Bubble>
              <motion.span style={{ scale: unscale }} className="absolute end-1 top-1 flex">
                <PointBadge point={point} />
              </motion.span>
            </motion.span>
            <motion.span style={{ y: captionY }} className="grid place-items-center">
              <motion.span
                style={{ opacity: captionOpacity }}
                className="col-start-1 row-start-1 flex justify-center"
              >
                {caption}
              </motion.span>
              <motion.span
                style={{ opacity: phaseOpacity }}
                className="col-start-1 row-start-1 flex justify-center"
              >
                <PhasePill point={point} />
              </motion.span>
            </motion.span>
          </motion.button>
        </div>
        <div className="pointer-events-none absolute inset-0 flex items-center gap-3 px-3 sm:gap-5 sm:px-4">
          <div ref={spacer} className="w-[38%] shrink-0 sm:w-[40%]" />
          {card ? (
            <motion.div
              style={{ opacity: cardOpacity, x: cardX, scale: cardScale }}
              inert={!focused}
              aria-hidden={!focused || undefined}
              className={cx('min-w-0 flex-1', focused && 'pointer-events-auto')}
            >
              {card}
            </motion.div>
          ) : null}
        </div>
      </motion.div>
    </li>
  );
}

/** A small marker on a bubble: something to do, done, closing soon, or cancelled. */
function PointBadge({ point }: { point: Point }) {
  const t = useTranslations('journey');
  if (point.badge === 'cancelled')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card">
        <Ban aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'done')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-success text-on-success shadow-card">
        <Check aria-hidden className="size-4" strokeWidth={3} />
      </span>
    );
  if (point.badge === 'deadline')
    return (
      <span className="grid size-7 place-items-center rounded-pill bg-danger text-on-danger shadow-card">
        <Clock aria-hidden className="size-4" />
      </span>
    );
  if (point.badge === 'action')
    return (
      <span
        aria-hidden
        className="relative flex size-5"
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
              onDone={() => setSheetOpen(false)}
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
