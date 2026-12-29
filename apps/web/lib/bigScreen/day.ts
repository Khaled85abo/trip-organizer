import { utcToZonedDate, type BigScreenStep, type BigScreenView } from '@trip-organizer/shared';

/** What the day shows on a big screen (docs/plans/shared-moments.md, section 5), pure. */
export interface ScreenDay {
  date: string;
  /** False for the next day that has steps, once today's are over. */
  isToday: boolean;
  now: BigScreenStep | null;
  next: BigScreenStep | null;
  /** What fits on the list: the step before now, then what comes. */
  rows: { step: BigScreenStep; phase: 'past' | 'now' | 'coming' }[];
}

const HOUR = 3_600_000;
export const SCREEN_ROWS = 6;

const endOf = (s: BigScreenStep) =>
  s.endAt ? Date.parse(s.endAt) : Date.parse(s.startAt) + (s.allDay ? 24 : 1) * HOUR;

export function screenDay(
  days: BigScreenView['days'],
  now: Date,
  timeZone: string,
): ScreenDay | null {
  // By the clock, not by the last answer: a screen without a connection passes midnight too.
  const today = utcToZonedDate(now, timeZone);
  const t = now.getTime();
  const left = days.filter((d) => d.date >= today && d.steps.length);
  const day = left.find((d) => d.date > today || d.steps.some((s) => endOf(s) > t)) ?? left.at(-1);
  if (!day) return null;
  const started = (s: BigScreenStep) => Date.parse(s.startAt) <= t;
  const running = day.steps.filter((s) => started(s) && endOf(s) > t);
  const next = day.steps.find((s) => !started(s)) ?? null;
  const current = running.at(-1) ?? null;
  const from = current ?? next;
  const at = from ? day.steps.indexOf(from) : day.steps.length;
  const first = Math.max(0, Math.min(at - 1, day.steps.length - SCREEN_ROWS));
  return {
    date: day.date,
    isToday: day.date === today,
    now: current,
    next,
    rows: day.steps.slice(first, first + SCREEN_ROWS).map((step) => ({
      step,
      phase: endOf(step) <= t ? 'past' : started(step) ? 'now' : 'coming',
    })),
  };
}

/** Whole days until the trip begins, by its own calendar; 0 from its first day on. */
export function daysUntil(startDate: string, now: Date, timeZone: string): number {
  const day = (at: Date) => Date.parse(`${utcToZonedDate(at, timeZone)}T00:00:00Z`);
  return Math.max(0, Math.round((day(new Date(startDate)) - day(now)) / (24 * HOUR)));
}

/**
 * The slideshow's next photo: one not shown in this round, the newest first,
 * so a photo just taken comes up next. When all were shown, a new round starts.
 */
export function nextPhoto<T extends { id: string }>(
  photos: T[],
  shown: ReadonlySet<string>,
  currentId: string | null,
): { photo: T | null; newRound: boolean } {
  const fresh = photos.find((p) => !shown.has(p.id));
  if (fresh) return { photo: fresh, newRound: false };
  const again = photos.find((p) => p.id !== currentId) ?? photos[0] ?? null;
  return { photo: again, newRound: true };
}
