'use client';

import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from 'motion/react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';

/**
 * The days of a trip as pages of paths, after design/: the Journey view's
 * frame, shared by the member's Journey and the organizer's path planner.
 * One page per day, side by side, that the member swipes between (or steps
 * through with the day tabs, or Arrow Left/Right on a point). Each day is a
 * path (docs/05-design-system.md#journey-view): a soft line down the middle
 * with an illustrated bubble per point; the point in focus moves aside, grows
 * and glows, with its card next to it. Later points are above, earlier below.
 * Only the day on screen is in the accessibility tree; its DOM is an ordered
 * list in time order. What a point shows is the caller's; how it moves is
 * this file's.
 */

/** After the last scroll event, the path settles on the nearest point. */
const SETTLE_MS = 140;
/**
 * A point far from the middle is drawn at this share of its focused size:
 * about 69 px on phones (78 px wide), growing to 92 px (104 px) in focus.
 */
const SMALL = 0.75;

/** One day: a page of the view. */
export interface PathDay<T> {
  /** `YYYY-MM-DD` in the trip's time zone. */
  day: string;
  /** Day number of the trip, counted from its first day; null for a day outside the trip. */
  n: number | null;
  /** In time order. */
  items: T[];
}

/** How one point looks; the path decides how it moves. */
export interface PointLook {
  /** The point's accessible name. */
  label: string;
  /** The illustrated bubble; it grows as the point comes into focus. */
  bubble: ReactNode;
  /** A small marker on the bubble's corner, kept at its size while the bubble grows. */
  badge?: ReactNode;
  /** Under the bubble while out of focus. */
  caption: ReactNode;
  /** Under the bubble in focus, in place of the caption. */
  focusCaption: ReactNode;
  /** Beside the bubble in focus; null until the point is near. */
  card: ReactNode | null;
  /** Exposed as `data-phase` for tests and styles. */
  phase?: string;
}

export interface DayPagerHandle {
  /** Focuses a point on any day; another day slides in with the point already in place. */
  goToPoint: (id: string, smooth?: boolean) => void;
}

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

/** What the pager asks of a day's path. */
interface DayPathHandle {
  /** Brings a point to the middle of the view (the caller has already given it focus). */
  focusPoint: (id: string, smooth: boolean) => void;
  /** Moves keyboard focus to the point in focus. */
  focusButton: () => void;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function DayPager<T>({
  ref,
  days,
  index,
  focusOf,
  getId,
  renderPoint,
  onActivate,
  onDayChange,
  onFocusChange,
  onInteract,
  sideButton,
  listLabel,
}: {
  ref?: Ref<DayPagerHandle>;
  days: PathDay<T>[];
  /** The day on screen. */
  index: number;
  /** The point in focus on a day. */
  focusOf: (day: PathDay<T>) => string;
  getId: (item: T) => string;
  renderPoint: (item: T, state: { focused: boolean; near: boolean }) => PointLook;
  /** A tap on the point in focus. */
  onActivate: (item: T) => void;
  onDayChange: (day: string) => void;
  onFocusChange: (day: string, id: string) => void;
  /** Called on every swipe, scroll and tap (the Journey waits for quiet before moving on its own). */
  onInteract?: () => void;
  /** Floats beside the day tabs, such as "Jump to now". */
  sideButton?: ReactNode;
  /** The accessible name of each day's list of points. */
  listLabel: string;
}) {
  const t = useTranslations('journey');
  const format = useFormatter();
  const reduced = useReducedMotionPreference();
  const frame = useRef<HTMLDivElement>(null);
  const pager = useRef<HTMLDivElement>(null);
  const paths = useRef(new Map<string, DayPathHandle>());
  const keyboardTo = useRef<string | null>(null);
  /** Where the pager is gliding to (scrollLeft), while it glides. */
  const pagerTarget = useRef<number | null>(null);
  /** The pager's position in days, as it scrolls: the day tabs follow it. */
  const pagerPosition = useMotionValue(index);
  const currentDay = days[index]?.day;

  const interact = useCallback(() => onInteract?.(), [onInteract]);

  // The days fill the screen down to its bottom edge, under the tab bar.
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

  /** Slides the pager to a day. Scroll offsets run negative in right-to-left layouts. */
  const scrollPager = useCallback(
    (i: number, smooth: boolean) => {
      const el = pager.current;
      if (!el) return;
      const sign = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
      const left = sign * i * el.clientWidth;
      const glides = smooth && !reduced && Math.abs(el.scrollLeft - left) > 1;
      // While it glides, the days it passes over do not take focus (see onPagerScroll).
      pagerTarget.current = glides ? left : null;
      el.scrollTo({ left, behavior: glides ? 'smooth' : 'instant' });
    },
    [reduced],
  );

  // Open on the day in focus, and stay on it when days come and go or the screen resizes.
  const syncPager = useEffectEvent(() => scrollPager(index, false));
  const dayKeys = days.map((d) => d.day).join();
  useLayoutEffect(() => {
    syncPager();
  }, [dayKeys]);
  useEffect(() => {
    const el = pager.current;
    if (!el) return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      syncPager();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /**
   * The page most in view becomes the day in focus, as the member swipes. A
   * glide to a chosen day has already picked its day: the ones it passes
   * over are skipped until it arrives.
   */
  const onPagerScroll = () => {
    const el = pager.current;
    if (!el?.clientWidth) return;
    pagerPosition.set(Math.abs(el.scrollLeft) / el.clientWidth);
    if (pagerTarget.current !== null) {
      if (Math.abs(el.scrollLeft - pagerTarget.current) > 1) return;
      pagerTarget.current = null;
    }
    const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
    const d = days[Math.min(days.length - 1, Math.max(0, i))];
    if (d && d.day !== currentDay) onDayChange(d.day);
  };

  /** A swipe takes over from any glide. */
  const takeOverPager = () => {
    interact();
    pagerTarget.current = null;
  };

  const goToDay = (i: number, keyboard = false) => {
    const d = days[i];
    if (!d) return;
    interact();
    if (keyboard) keyboardTo.current = d.day;
    onDayChange(d.day);
    scrollPager(i, true);
  };

  // A day reached from the keyboard takes keyboard focus once it is no longer inert.
  useEffect(() => {
    if (!currentDay || keyboardTo.current !== currentDay) return;
    keyboardTo.current = null;
    paths.current.get(currentDay)?.focusButton();
  }, [currentDay]);

  const goToPoint = (id: string, smooth = true) => {
    const i = days.findIndex((d) => d.items.some((item) => getId(item) === id));
    const d = days[i];
    if (!d) return;
    interact();
    onFocusChange(d.day, id);
    const path = paths.current.get(d.day);
    if (i === index) {
      path?.focusPoint(id, smooth);
      return;
    }
    path?.focusPoint(id, false);
    onDayChange(d.day);
    scrollPager(i, smooth);
  };

  useImperativeHandle(ref, () => ({ goToPoint }));

  const dayLabel = (day: string, style: 'weekday' | 'long') =>
    format.dateTime(
      new Date(`${day}T12:00:00Z`),
      style === 'long'
        ? { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }
        : { weekday: 'short', day: 'numeric', timeZone: 'UTC' },
    );
  const longLabel = (d: PathDay<T>) =>
    d.n === null
      ? t('dayOutside', { day: dayLabel(d.day, 'long') })
      : t('dayMarker', { day: dayLabel(d.day, 'long'), n: d.n });

  return (
    <div className="relative flex flex-col gap-3">
      {/*
       * The day tabs sit just above the tab bar, where the thumb is and
       * clear of the city at the top. The side button floats beside them in
       * a column of its own, so it never moves them. Both come first in the
       * DOM, before the days they choose between.
       */}
      {days.length > 1 || sideButton ? (
        <div
          data-testid="journey-day-bar"
          className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] z-30 mx-auto grid max-w-lg grid-cols-[minmax(3.25rem,1fr)_minmax(0,max-content)_minmax(3.25rem,1fr)] items-center gap-2 px-3"
        >
          <span aria-hidden />
          {days.length > 1 ? (
            <DayTabs
              days={days}
              index={index}
              position={pagerPosition}
              weekday={(d) => dayLabel(d, 'weekday')}
              longLabel={longLabel}
              onPick={(i) => goToDay(i)}
            />
          ) : (
            <span aria-hidden />
          )}
          {sideButton ?? null}
        </div>
      ) : null}

      {/* The path fades out under the day tabs and the tab bar. */}
      <div
        ref={frame}
        className="relative -mx-4 h-[calc(100dvh-15rem)] [mask-image:linear-gradient(to_bottom,transparent,#000_2.5rem,#000_calc(100%-9.5rem),transparent_calc(100%-5rem))] sm:mx-0"
      >
        <div
          ref={pager}
          onScroll={onPagerScroll}
          onScrollEnd={() => {
            pagerTarget.current = null;
            onPagerScroll();
          }}
          onTouchStart={takeOverPager}
          onWheel={takeOverPager}
          className="absolute inset-0 flex snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none]"
        >
          {days.map((d, i) => (
            <section
              key={d.day}
              aria-label={longLabel(d)}
              inert={i !== index}
              className="relative h-full w-full shrink-0 snap-start snap-always [container-type:size]"
            >
              <DayPath
                ref={(handle) => {
                  if (!handle) return;
                  paths.current.set(d.day, handle);
                  return () => {
                    if (paths.current.get(d.day) === handle) paths.current.delete(d.day);
                  };
                }}
                items={d.items}
                getId={getId}
                renderPoint={renderPoint}
                listLabel={listLabel}
                focusedId={focusOf(d)}
                onFocusChange={(id) => onFocusChange(d.day, id)}
                onInteract={interact}
                onActivate={onActivate}
                onStepDay={(step) => goToDay(i + step, true)}
              />
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * One day's path. It scrolls on its own, and the point crossing the middle
 * of the view takes focus. When the member lets go, the nearest point
 * settles in the middle on a soft spring.
 */
function DayPath<T>({
  ref,
  items,
  getId,
  renderPoint,
  listLabel,
  focusedId,
  onFocusChange,
  onInteract,
  onActivate,
  onStepDay,
}: {
  ref?: Ref<DayPathHandle>;
  items: T[];
  getId: (item: T) => string;
  renderPoint: (item: T, state: { focused: boolean; near: boolean }) => PointLook;
  listLabel: string;
  focusedId: string;
  onFocusChange: (id: string) => void;
  onInteract: () => void;
  onActivate: (item: T) => void;
  /** +1 for the next day, -1 for the previous one. */
  onStepDay: (step: 1 | -1) => void;
}) {
  const reduced = useReducedMotionPreference();
  const scroller = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const rows = useRef(new Map<string, Row>());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const focusTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const glide = useRef<AnimationPlaybackControls | null>(null);
  const touching = useRef(false);
  const scrollTop = useMotionValue(0);
  const viewHeight = useMotionValue(0);
  // The line runs from the first point's bubble to the last one's, and no further.
  const lineTop = useMotionValue(0);
  const lineHeight = useMotionValue(0);

  /** Reads where every point sits; the points' motion follows the scroll from there. */
  const measure = useCallback(() => {
    const box = scroller.current;
    if (!box) return;
    viewHeight.set(box.clientHeight);
    scrollTop.set(box.scrollTop);
    const origin = box.getBoundingClientRect().top - box.scrollTop;
    let lineStart = Infinity;
    let lineEnd = -Infinity;
    for (const row of rows.current.values()) {
      // Offsets ignore the motion's transforms: the bubble's resting middle, in the list.
      const middle = row.li.offsetTop + row.bubble.offsetTop + row.bubble.offsetHeight / 2;
      lineStart = Math.min(lineStart, middle);
      lineEnd = Math.max(lineEnd, middle);
      const rect = row.li.getBoundingClientRect();
      row.center.set(rect.top - origin + rect.height / 2);
      row.height.set(rect.height);
      // Offsets, not rects: the depth effect scales the row, the layout does not.
      const overlay = row.spacer.offsetParent as HTMLElement | null;
      if (overlay)
        row.shift.set(row.spacer.offsetLeft + row.spacer.offsetWidth / 2 - overlay.clientWidth / 2);
      row.size.set(row.bubble.offsetHeight);
    }
    lineTop.set(Number.isFinite(lineStart) ? lineStart : 0);
    lineHeight.set(Number.isFinite(lineEnd) ? Math.max(0, lineEnd - lineStart) : 0);
  }, [scrollTop, viewHeight, lineTop, lineHeight]);

  const register = useCallback((id: string, row: Row) => {
    rows.current.set(id, row);
    return () => {
      if (rows.current.get(id) === row) rows.current.delete(id);
    };
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, items]);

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

  /** Centres a point in the view, inside the path only (never the page). */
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

  useImperativeHandle(
    ref,
    () => ({
      focusPoint: scrollToPoint,
      focusButton: () => buttons.current.get(focusedId)?.focus({ preventScroll: true }),
    }),
    [scrollToPoint, focusedId],
  );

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
  const reportFocus = useEffectEvent((id: string) => onFocusChange(id));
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
        focusTimer.current = setTimeout(() => reportFocus(id), reduced ? 0 : 60);
      },
      { root: box, rootMargin: `-${half - 1}px 0px -${half - 1}px 0px`, threshold: 0 },
    );
    for (const row of rows.current.values()) observer.observe(row.li);
    return () => observer.disconnect();
  }, [items, reduced]);

  const onScroll = () => {
    const box = scroller.current;
    if (!box) return;
    scrollTop.set(box.scrollTop);
    if (glide.current) return;
    onInteract();
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(settle, SETTLE_MS);
  };

  /** The member takes over: stop any glide and wait for them to let go. */
  const takeOver = () => {
    onInteract();
    stopGlide();
  };

  const focusPoint = (id: string) => {
    onInteract();
    onFocusChange(id);
    scrollToPoint(id, true);
  };

  const onKey = (event: KeyboardEvent<HTMLElement>, index: number) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
      onStepDay((event.key === 'ArrowRight') !== rtl ? 1 : -1);
      return;
    }
    const target =
      event.key === 'ArrowUp' ? index + 1 : event.key === 'ArrowDown' ? index - 1 : null;
    if (target === null) return;
    event.preventDefault();
    const item = items[target];
    if (item === undefined) return;
    const id = getId(item);
    buttons.current.get(id)?.focus({ preventScroll: true });
    focusPoint(id);
  };

  const focusedIndex = items.findIndex((item) => getId(item) === focusedId);
  const track: Track = { scrollTop, viewHeight, reduced, register };

  return (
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
      className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-y-contain [scrollbar-width:none]"
    >
      <ol
        ref={list}
        aria-label={listLabel}
        className="relative mx-auto flex max-w-2xl flex-col-reverse py-[calc(50cqh-6.5rem)]"
      >
        {items.length > 1 ? (
          <motion.span
            aria-hidden
            style={{ top: lineTop, height: lineHeight }}
            className="journey-path absolute start-1/2 w-[3px] -translate-x-1/2 rounded-pill rtl:translate-x-1/2"
          />
        ) : null}
        {items.map((item, index) => {
          const id = getId(item);
          const isFocused = id === focusedId;
          return (
            <PathPoint
              key={id}
              id={id}
              // The neighbours' cards are ready before they arrive, so nothing pops in.
              look={renderPoint(item, {
                focused: isFocused,
                near: Math.abs(index - focusedIndex) <= 1,
              })}
              focused={isFocused}
              track={track}
              buttonRef={(el) => {
                if (el) buttons.current.set(id, el);
                else buttons.current.delete(id);
              }}
              onFocus={() => {
                if (!isFocused) focusPoint(id);
              }}
              onKeyDown={(e) => onKey(e, index)}
              onClick={() => {
                if (isFocused) onActivate(item);
                else focusPoint(id);
              }}
            />
          );
        })}
      </ol>
    </div>
  );
}

/**
 * One point on the path. Everything about how it looks in focus (moving
 * aside, growing, its card fading in, the caption giving way to "Now" or
 * "in 2 days") follows one number: how close the point is to the middle of
 * the view. So the bubbles glide with the member's finger and never jump
 * when the focus changes hands. Under reduced motion the number is simply
 * 1 for the point in focus and 0 for the others.
 */
function PathPoint({
  id,
  look,
  focused,
  track,
  buttonRef,
  onFocus,
  onKeyDown,
  onClick,
}: {
  id: string;
  look: PointLook;
  focused: boolean;
  track: Track;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onFocus: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onClick: () => void;
}) {
  const li = useRef<HTMLLIElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  // Far away until measured, so nothing starts out of place.
  const center = useMotionValue(-1e6);
  const height = useMotionValue(208);
  const shift = useMotionValue(0);
  const size = useMotionValue(92);
  const focusValue = useMotionValue(focused ? 1 : 0);
  const { register, scrollTop, viewHeight, reduced } = track;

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

  return (
    <li
      ref={li}
      data-id={id}
      data-phase={look.phase}
      className={cx('relative h-[13rem]', focused && 'z-20')}
    >
      <motion.div style={{ opacity: depthOpacity, scale: depthScale }} className="absolute inset-0">
        <div className="absolute inset-0 grid place-items-center">
          <motion.button
            type="button"
            ref={buttonRef}
            style={{ x }}
            aria-current={focused ? 'step' : undefined}
            aria-label={look.label}
            onFocus={onFocus}
            onKeyDown={onKeyDown}
            onClick={onClick}
            className="group flex flex-col items-center gap-2 rounded-[2rem] outline-offset-4"
          >
            <motion.span ref={bubble} style={{ scale }} className="relative">
              {look.bubble}
              <motion.span style={{ scale: unscale }} className="absolute end-1 top-1 flex">
                {look.badge}
              </motion.span>
            </motion.span>
            <motion.span style={{ y: captionY }} className="grid place-items-center">
              <motion.span
                style={{ opacity: captionOpacity }}
                className="col-start-1 row-start-1 flex justify-center"
              >
                {look.caption}
              </motion.span>
              <motion.span
                style={{ opacity: phaseOpacity }}
                className="col-start-1 row-start-1 flex justify-center"
              >
                {look.focusCaption}
              </motion.span>
            </motion.span>
          </motion.button>
        </div>
        <div className="pointer-events-none absolute inset-0 flex items-center gap-3 px-3 sm:gap-5 sm:px-4">
          <div ref={spacer} className="w-[34%] shrink-0 sm:w-[38%]" />
          {look.card ? (
            <motion.div
              style={{ opacity: cardOpacity, x: cardX, scale: cardScale }}
              inert={!focused}
              aria-hidden={!focused || undefined}
              className={cx('min-w-0 flex-1', focused && 'pointer-events-auto')}
            >
              {look.card}
            </motion.div>
          ) : null}
        </div>
      </motion.div>
    </li>
  );
}

/**
 * The days as tabs, in a frosted pill just above the tab bar: "Day 1 Fri 11",
 * "Day 2 Sat 12", … The highlight and the sizes follow the pager's scroll
 * position, so they glide with the member's finger during a swipe and on the
 * same glide after a tap; the day in view is the larger, solid one. Under
 * reduced motion the pager jumps, and so do they.
 */
function DayTabs<T>({
  days,
  index,
  position,
  weekday,
  longLabel,
  onPick,
}: {
  days: PathDay<T>[];
  index: number;
  /** The pager's position in days (1.5 is halfway from the second day to the third). */
  position: MotionValue<number>;
  weekday: (day: string) => string;
  longLabel: (day: PathDay<T>) => string;
  onPick: (index: number) => void;
}) {
  const t = useTranslations('journey');
  const row = useRef<HTMLDivElement>(null);
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const x = useMotionValue(0);
  const width = useMotionValue(0);

  // The highlight travels between the tabs as the pager moves, re-measured when the row resizes.
  useLayoutEffect(() => {
    let boxes: { left: number; width: number }[] = [];
    const place = (p: number) => {
      if (!boxes.length) return;
      const clamped = Math.max(0, Math.min(boxes.length - 1, p));
      const i = Math.floor(clamped);
      const f = clamped - i;
      const a = boxes[i]!;
      const b = boxes[i + 1] ?? a;
      x.set(a.left + (b.left - a.left) * f);
      width.set(a.width + (b.width - a.width) * f);
    };
    const measure = () => {
      boxes = chips.current
        .slice(0, days.length)
        .map((c) => ({ left: c?.offsetLeft ?? 0, width: c?.offsetWidth ?? 0 }));
      place(position.get());
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (row.current) observer.observe(row.current);
    const unsubscribe = position.on('change', place);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [days.length, position, x, width]);

  // With many days the row scrolls: keep the day in view in the middle of it.
  useEffect(() => {
    chips.current[index]?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: 'smooth',
    });
  }, [index]);

  return (
    <nav aria-label={t('days')} className="pointer-events-auto min-w-0">
      <div
        ref={row}
        className="glass relative flex max-w-full items-center gap-0.5 overflow-x-auto rounded-pill p-1 shadow-card [scrollbar-width:none]"
      >
        <motion.span
          aria-hidden
          style={{ x, width, left: 0 }}
          className="absolute top-1 h-9 rounded-pill bg-primary shadow-card"
        />
        {days.map((d, i) => (
          <DayTab
            key={d.day}
            ref={(el) => {
              chips.current[i] = el;
            }}
            i={i}
            n={d.n}
            weekday={weekday(d.day)}
            label={longLabel(d)}
            current={i === index}
            position={position}
            onClick={() => onPick(i)}
          />
        ))}
      </div>
    </nav>
  );
}

/** One day's tab: grows and turns to the highlight's colours as its day comes into view. */
function DayTab({
  ref,
  i,
  n,
  weekday,
  label,
  current,
  position,
  onClick,
}: {
  ref: Ref<HTMLButtonElement>;
  i: number;
  /** Null for a day outside the trip: the tab shows only its date. */
  n: number | null;
  weekday: string;
  label: string;
  current: boolean;
  position: MotionValue<number>;
  onClick: () => void;
}) {
  const t = useTranslations('journey');
  // 1 when this day fills the pager, 0 a whole day away.
  const near = useTransform(position, (p) => Math.max(0, 1 - Math.abs(p - i)));
  const scale = useTransform(near, [0, 1], [0.9, 1]);
  const onHighlight = useTransform(near, [0.35, 0.75], [0, 1]);
  const offHighlight = useTransform(onHighlight, (v) => 1 - v);
  const line = (strong: string, soft: string) =>
    n === null ? (
      <span className={cx('text-sm font-extrabold', strong)}>{weekday}</span>
    ) : (
      <>
        <span className={cx('text-sm font-extrabold', strong)}>{t('dayShort', { n })}</span>
        <span className={cx('text-xs font-semibold', soft)}>{weekday}</span>
      </>
    );
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-current={current ? 'date' : undefined}
      onClick={onClick}
      className="relative grid h-9 shrink-0 place-items-center rounded-pill px-3 outline-offset-2"
    >
      <motion.span style={{ scale }} className="col-start-1 row-start-1 grid place-items-center">
        <motion.span
          style={{ opacity: offHighlight }}
          className="col-start-1 row-start-1 flex items-baseline gap-1 whitespace-nowrap"
        >
          {line('text-text', 'text-text-muted')}
        </motion.span>
        <motion.span
          style={{ opacity: onHighlight }}
          className="col-start-1 row-start-1 flex items-baseline gap-1 whitespace-nowrap"
        >
          {line('text-on-primary', 'text-on-primary')}
        </motion.span>
      </motion.span>
    </button>
  );
}
