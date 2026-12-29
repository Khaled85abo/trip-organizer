import {
  dismissPlanCheckInputSchema,
  MAX_DISMISSED_CHECKS,
  tripHolidaysInputSchema,
} from '@trip-organizer/shared';
import { assertWritable, master, organizerAccess, requireUser } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { tripHolidays } from './holidays';

/**
 * The plan checker's server half (docs/plans/day-companions.md, section 7):
 * the destination's public holidays, and the findings organizers dismissed.
 * The checks themselves run in the organizer's browser on the timeline.
 */
export function registerPlanChecks(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('tripHolidays', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripHolidaysInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    return tripHolidays(Parse, deps, trip);
  });

  Parse.Cloud.define('dismissPlanCheck', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(dismissPlanCheckInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const list = ((trip.get('planChecksDismissed') as string[] | undefined) ?? []).filter(
      (k) => k !== input.key,
    );
    list.push(input.key);
    trip.set('planChecksDismissed', list.slice(-MAX_DISMISSED_CHECKS));
    await trip.save(null, master);
    return { dismissed: true };
  });
}
