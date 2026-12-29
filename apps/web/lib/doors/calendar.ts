import { utcToZonedDate } from '@trip-organizer/shared';
import { addDays } from '@/lib/day/brief';
import type { Point } from '@/lib/trip/points';

/**
 * The trip's advent calendar (docs/plans/quiet-helpers.md, section 7): its
 * doors, how they share the cover photo, and what an empty door shows from
 * the trip itself. Pure.
 */
export type DoorCount = 7 | 10 | 14;

/** A door's date (noon UTC), counted in days, so a clock change on the way does not matter. */
export const doorDate = (startDate: string, timeZone: string, door: number): Date =>
  new Date(`${addDays(utcToZonedDate(new Date(startDate), timeZone), -door)}T12:00:00Z`);

/** The doors in order: one for each of the last days, and the day of departure (0). */
export const doorDays = (count: number): number[] =>
  Array.from({ length: count + 1 }, (_, i) => count - i);

/** Columns and rows of the picture; with 10 doors the last one is two pieces wide. */
export const doorGrid: Record<DoorCount, { columns: number; rows: number }> = {
  7: { columns: 4, rows: 2 },
  10: { columns: 4, rows: 3 },
  14: { columns: 5, rows: 3 },
};

export type DoorFill =
  | { kind: 'first'; point: Point }
  | { kind: 'packing' }
  | { kind: 'ask'; point: Point; actionId: string }
  | { kind: 'weather'; tempC: number }
  | { kind: 'step'; point: Point }
  | { kind: 'wait' };

const ASK_WITHIN_MS = 48 * 3_600_000;
/** From here on the forecast for the first day is one to rely on. */
const WEATHER_DOOR = 3;
/** Getting there and being told things are not what people count the days for. */
const plain = new Set(['transport', 'briefing', 'gathering']);

/** What stands behind a door the organizers left empty. */
export function fillDoor({
  door,
  daysLeft,
  count,
  points,
  firstDayTempC,
  now,
}: {
  door: number;
  /** Days left today: a choice that closes soon belongs behind today's door only. */
  daysLeft: number;
  count: number;
  points: readonly Point[];
  firstDayTempC: number | null;
  now: Date;
}): DoorFill {
  const mine = points.filter((p) => p.joined && p.activity.status !== 'cancelled');
  if (door === 0) return mine[0] ? { kind: 'first', point: mine[0] } : { kind: 'wait' };
  if (door === daysLeft) {
    const soon = mine
      .flatMap((point) =>
        point.open.flatMap((a) => {
          const left = a.deadline ? Date.parse(a.deadline) - now.getTime() : -1;
          return left > 0 && left <= ASK_WITHIN_MS ? [{ point, actionId: a.id, left }] : [];
        }),
      )
      .sort((a, b) => a.left - b.left)[0];
    if (soon) return { kind: 'ask', point: soon.point, actionId: soon.actionId };
  }
  if (door === 1) return { kind: 'packing' };
  if (door === WEATHER_DOOR && firstDayTempC !== null)
    return { kind: 'weather', tempC: firstDayTempC };
  const treats = mine.filter((p) => !plain.has(p.activity.type));
  const from = treats.length ? treats : mine;
  return from.length
    ? { kind: 'step', point: from[(count - door) % from.length]! }
    : { kind: 'wait' };
}

export const openedKey = (userId: string, tripId: string) => `to_doors:${userId}:${tripId}`;

/** The doors this member opened on this phone. */
export function readOpened(raw: string | null): Set<number> {
  try {
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((n): n is number => Number.isInteger(n)) : []);
  } catch {
    return new Set();
  }
}
