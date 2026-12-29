import {
  distanceMeters,
  ticketedConfigSchema,
  utcToZonedDate,
  type GeoPoint,
} from '@trip-organizer/shared';
import { WALKABLE_M, walkMinutes } from '@/lib/plan/checker';
import { endOf, type Point } from '@/lib/trip/points';

/**
 * What the simple view says (docs/plans/quiet-helpers.md, section 6): the one
 * step that runs now, the one after it, and when to leave for it. Pure.
 */
export interface SimpleStep {
  point: Point;
  /** When it starts for this member: their booked slot, when they have one. */
  start: Date;
}
export interface SimpleNext extends SimpleStep {
  /** On foot from the step before, when both places are known and near enough to walk. */
  leave: { at: Date; minutes: number } | null;
}

/** The member's own start of a step: the slot they booked, or the step's. */
export function startFor(point: Point): Date {
  const { activity, choice } = point;
  if (activity.type === 'ticketed') {
    const slotId = (choice?.value as { slotId?: string } | undefined)?.slotId;
    const config = slotId ? ticketedConfigSchema.safeParse(activity.config) : null;
    const slot = config?.success ? config.data.slots.find((s) => s.id === slotId) : undefined;
    if (slot) return new Date(slot.startAt);
  }
  return new Date(activity.startAt);
}

const FIVE_MIN = 5 * 60_000;
/** Leaving times are said in steps of five minutes, never later than needed. */
const floorToFive = (ms: number) => new Date(Math.floor(ms / FIVE_MIN) * FIVE_MIN);

export function simpleSteps(
  points: readonly Point[],
  timeZone: string,
  now: Date,
): { now: SimpleStep | null; next: SimpleNext | null } {
  const t = now.getTime();
  const steps = points
    .filter((p) => p.joined && p.activity.status !== 'cancelled')
    .map((point) => ({ point, start: startFor(point) }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const started = steps.filter((s) => s.start.getTime() <= t);
  const running = started.filter((s) => endOf(s.point.activity) > t);
  // The latest to start, so a stay that began days ago does not hide today's lunch.
  const current = running.at(-1) ?? null;
  const next = steps.find((s) => s.start.getTime() > t);
  if (!next) return { now: current, next: null };

  const day = (d: Date) => utcToZonedDate(d, timeZone);
  const placeOf = (s: SimpleStep): GeoPoint | null => s.point.activity.location?.geo ?? null;
  const from = [...started].reverse().find((s) => day(s.start) === day(next.start) && placeOf(s));
  const to = placeOf(next);
  let leave: SimpleNext['leave'] = null;
  if (from && to && !next.point.activity.allDay) {
    const meters = distanceMeters(placeOf(from)!, to);
    // Next door needs no leaving time, and farther than a walk the group rides.
    if (meters > 100 && meters <= WALKABLE_M) {
      const minutes = walkMinutes(meters);
      leave = { at: floorToFive(next.start.getTime() - minutes * 60_000), minutes };
    }
  }
  return { now: current, next: { ...next, leave } };
}
