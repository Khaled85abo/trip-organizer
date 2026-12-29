import type { Point } from '@/lib/trip/points';

/** The trip passport's rules (docs/plans/day-companions.md, section 8). Pure. */

/**
 * Whether the member completed a to-do of this step. A point's `responses` is
 * the member's whole map of answers, so only the step's own actions count.
 */
export function didStepTodo(point: Point): boolean {
  return point.actions.some((a) => point.responses.get(a.id)?.status === 'done');
}

/** Every choice made before it closed, and at least one: the *Early chooser* stamp. */
export function earlyChooser(points: Point[]): boolean {
  const choices = points.flatMap((p) =>
    p.actions.filter((a) => a.kind === 'choose').map((a) => ({ a, r: p.responses.get(a.id) })),
  );
  return (
    choices.length > 0 &&
    choices.every(({ a, r }) => r?.status === 'done' && (!a.deadline || r.at <= a.deadline))
  );
}
