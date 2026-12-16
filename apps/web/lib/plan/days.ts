import { calendarDays } from '@trip-organizer/shared';
import type { PathDay } from '@/components/journey/DayPager';
import type { Point } from '@/lib/trip/points';

/** A point on the path planner: the plus that opens the step gallery, or a step. */
export type PlanItem =
  { kind: 'add'; id: string; day: string } | { kind: 'step'; id: string; point: Point };

/**
 * The path planner's days (components/plan/PathPlanner.tsx): every day of
 * the trip, an empty one included, and the days outside the trip's dates
 * that have steps (numbered null). Each day has its steps in time order,
 * then the plus where the next step goes (on an empty day, the plus alone);
 * an archived trip, which takes no new steps, has no plus.
 */
export function planDays(
  points: Point[],
  firstDay: string,
  lastDay: string,
  withAdd: boolean,
): PathDay<PlanItem>[] {
  const keys = new Set(calendarDays(firstDay, lastDay));
  for (const point of points) keys.add(point.day);
  const origin = Date.parse(`${firstDay}T00:00:00Z`);
  return [...keys].sort().map((day) => {
    const inside = day >= firstDay && day <= lastDay;
    const steps = points
      .filter((p) => p.day === day)
      .sort((a, b) => a.activity.startAt.localeCompare(b.activity.startAt))
      .map((point): PlanItem => ({ kind: 'step', id: point.activity.id, point }));
    return {
      day,
      n: inside ? Math.round((Date.parse(`${day}T00:00:00Z`) - origin) / 86_400_000) + 1 : null,
      items: withAdd ? [...steps, { kind: 'add', id: `add-${day}`, day }] : steps,
    };
  });
}
