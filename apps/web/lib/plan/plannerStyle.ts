/**
 * Which planner an organizer uses: the path (the Journey view, with a plus to
 * add steps) or the list (the days one under the other). Remembered in a
 * cookie, like the appearance preferences, so the server renders the chosen
 * one on the first paint.
 */
export const plannerStyles = ['path', 'list'] as const;
export type PlannerStyle = (typeof plannerStyles)[number];

export const PLANNER_COOKIE = 'to_planner';

/** The path planner is the default; the list stays one tap away. */
export function parsePlannerStyle(value: string | undefined): PlannerStyle {
  return value === 'list' ? 'list' : 'path';
}
