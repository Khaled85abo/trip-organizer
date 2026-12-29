import {
  checkMealInputSchema,
  defaultTripSettings,
  mealCheckOpen,
  tripHolidaysInputSchema,
  type TranslatableText,
  type TripSettings,
} from '@trip-organizer/shared';
import {
  assertWritable,
  audit,
  findAll,
  master,
  memberPrivateAcl,
  organizerAccess,
  organizerUsers,
  requireUser,
  tripAccess,
  type ParseObject,
} from '../context';
import { invalid, parseInput } from '../errors';
import { activityOfTrip } from '../media/photos';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

const DAY = 86_400_000;

/** When a meal check is deleted: with the trip's health data, its retention days after the end. */
export function healthPurgeAt(trip: ParseObject): Date {
  const settings = { ...defaultTripSettings, ...(trip.get('settings') ?? {}) } as TripSettings;
  const end = (trip.get('endDate') as Date).getTime();
  return new Date(end + (settings.retentionDays + 1) * DAY);
}

/**
 * The meal check (docs/plans/day-companions.md, section 2): after a meal a
 * member says *My meal was right* or *Something was wrong*. One answer per
 * member and meal, which they can change while the check is open. A problem
 * tells the organizers in the app; the kitchen's link counts problems only.
 */
export function registerMealCheck(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('checkMeal', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(checkMealInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    // The trip's health data is gone: so is the meal check.
    if (access.trip.get('purgedAt')) throw invalid('MEAL_CHECK_CLOSED');
    const meal = (await activityOfTrip(Parse, input.tripId, input.activityId))!;
    if (meal.get('type') !== 'meal') throw invalid('NOT_A_MEAL');
    if (
      !mealCheckOpen({
        startAt: meal.get('startAt') as Date,
        endAt: (meal.get('endAt') as Date | undefined) ?? null,
        status: meal.get('status') as string,
      })
    )
      throw invalid('MEAL_CHECK_CLOSED');

    const existing = await new Parse.Query('MealCheck')
      .equalTo('activity', meal)
      .equalTo('tripMember', access.member)
      .first(master);
    const row = existing ?? new Parse.Object('MealCheck');
    const wasOk = existing ? Boolean(existing.get('ok')) : true;
    row.set({
      trip: access.trip,
      activity: meal,
      tripMember: access.member,
      ok: input.ok,
      at: new Date(),
      purgeAt: healthPurgeAt(access.trip),
    });
    if (!input.ok && input.note) row.set('note', input.note);
    else row.unset('note');
    row.setACL(memberPrivateAcl(Parse, access.trip.id!, user));
    await row.save(null, master);

    if (!input.ok && wasOk) {
      const organizers = (await organizerUsers(Parse, access.trip)).filter((u) => u.id !== user.id);
      // Reports in the hours after a meal can mean an allergen slip: they come
      // through quiet hours then (grouped per meal, docs/plans/web-push.md 3.6).
      const startedAt = (meal.get('startAt') as Date | undefined)?.getTime() ?? 0;
      await notify(Parse, deps, {
        users: organizers,
        trip: access.trip,
        kind: 'meal_issue',
        urgent: Date.now() - startedAt <= 6 * 3600_000,
        payload: {
          activity: meal.get('title') as TranslatableText,
          activityId: meal.id,
        },
      });
    }
    return { ok: input.ok };
  });

  /**
   * Every member's meal checks, lines included, for the dashboard: organizers
   * only, all rows (not Parse's first thousand), and the read is audited like
   * any other read of health data (docs/plans/security-review.md, S9).
   */
  Parse.Cloud.define('mealCheckReport', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripHolidaysInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const rows = await findAll(new Parse.Query('MealCheck').equalTo('trip', trip));
    if (rows.length)
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'private.read',
        target: 'mealChecks',
      });
    return rows.map((r) => ({
      id: r.id!,
      activityId: (r.get('activity') as ParseObject).id!,
      memberId: (r.get('tripMember') as ParseObject).id!,
      ok: Boolean(r.get('ok')),
      note: (r.get('note') as string | undefined) ?? null,
      at: (r.get('at') as Date).toISOString(),
    }));
  });
}
