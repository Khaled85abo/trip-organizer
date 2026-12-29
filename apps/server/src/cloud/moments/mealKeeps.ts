import { canKeepMeal, keepMealInputSchema, mealConfigSchema } from '@trip-organizer/shared';
import { joinsStep } from '../actions/actions';
import { healthPurgeAt } from '../companions/mealCheck';
import {
  assertWritable,
  findAll,
  keyedLock,
  master,
  objectAccess,
  requireUser,
  skippersOf,
  userOnlyAcl,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/**
 * How many of those who eat asked for their meal to be kept: all that
 * organizers and the kitchen ever get. Null where it is not offered.
 */
export async function mealsToKeep(
  Parse: ParseSdk,
  meal: ParseObject,
  attending: ReadonlySet<string>,
): Promise<number | null> {
  if (meal.get('type') !== 'meal') return null;
  if (!mealConfigSchema.parse(meal.get('config')).keepForLater) return null;
  const rows = await findAll(new Parse.Query('MealKeep').equalTo('activity', meal));
  return rows.filter((r) => attending.has((r.get('tripMember') as ParseObject).id!)).length;
}

/**
 * Keep my meal for later (docs/plans/shared-moments.md, section 4): someone
 * who fasts or arrives late asks the kitchen to keep their plate. Nobody is
 * told who or why, and no notification is sent: the number is on the kitchen's
 * page and in the organizers' list for the meal.
 */
export function registerMealKeeps(Parse: ParseSdk) {
  const lock = keyedLock();

  Parse.Cloud.define('keepMeal', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId, keep } = parseInput(keepMealInputSchema, request.params);
    const { object: meal, member, trip } = await objectAccess(Parse, 'Activity', activityId, user);
    assertWritable(trip);
    if (meal.get('type') !== 'meal' || !mealConfigSchema.parse(meal.get('config')).keepForLater)
      throw invalid('KEEP_NOT_OFFERED');
    const span = { startAt: meal.get('startAt') as Date, status: meal.get('status') as string };
    if (!canKeepMeal(span) || trip.get('purgedAt')) throw invalid('STEP_OVER');
    if (
      keep &&
      (!(await joinsStep(Parse, meal, member)) || (await skippersOf(Parse, meal)).has(member.id!))
    )
      throw invalid('NOT_PARTICIPANT');

    const release = await lock(member.id!);
    try {
      const existing = await new Parse.Query('MealKeep')
        .equalTo('activity', meal)
        .equalTo('tripMember', member)
        .first(master);
      if (!keep) {
        if (existing) await existing.destroy(master);
      } else if (!existing) {
        const row = new Parse.Object('MealKeep');
        row.set({ trip, activity: meal, tripMember: member, purgeAt: healthPurgeAt(trip) });
        row.setACL(userOnlyAcl(Parse, user));
        await row.save(null, master);
      }
      return { keep };
    } finally {
      release();
    }
  });
}
