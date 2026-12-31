import { z } from 'zod';
import { isWishKind } from '../modules/ideas';
import type { StepKindId } from '../modules/steps';
import { objectIdSchema } from './ids';

/** Wish cards (docs/plans/playful-planning.md, section 5). */
export const saveWishInputSchema = z.strictObject({
  tripId: objectIdSchema,
  kind: z.string().refine(isWishKind, 'Not an activity to wish for'),
  on: z.boolean(),
});

export const tripWishesInputSchema = z.strictObject({ tripId: objectIdSchema });

/** What `tripWishes` answers: how many hearts, never whose. */
export interface TripWishes {
  /** Hearts by kind of step. */
  hearts: Record<string, number>;
  /** The caller's own. */
  mine: StepKindId[];
  /** How many members have given a heart. */
  people: number;
}
