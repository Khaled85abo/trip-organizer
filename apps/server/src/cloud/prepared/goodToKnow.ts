import {
  goodToKnowInputSchema,
  saveGoodToKnowInputSchema,
  type GoodToKnow,
} from '@trip-organizer/shared';
import { tripHolidays } from '../companions/holidays';
import { assertWritable, master, organizerAccess, requireUser, tripAccess } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { newRates } from './rates';

/**
 * *Good to know* (docs/plans/well-prepared.md, section 3): what the phone
 * cannot know by itself about a destination. Its customs, plugs and phrases
 * are tables in the app. One call, so the phone can keep it as one answer.
 */
export function registerGoodToKnow(Parse: ParseSdk, deps: CloudDeps) {
  const rates = newRates(Parse, deps);

  Parse.Cloud.define('goodToKnow', async (request): Promise<GoodToKnow> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(goodToKnowInputSchema, request.params);
    const { trip } = await tripAccess(Parse, tripId, user);
    const [{ enabled, holidays }, exchange] = await Promise.all([
      tripHolidays(Parse, deps, trip),
      rates(),
    ]);
    return {
      notes: (trip.get('goodToKnow') as string | undefined) ?? null,
      holidays: enabled ? holidays : null,
      rates: exchange,
    };
  });

  Parse.Cloud.define('saveGoodToKnow', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId, notes } = parseInput(saveGoodToKnowInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    assertWritable(trip);
    if (notes) trip.set('goodToKnow', notes);
    else trip.unset('goodToKnow');
    await trip.save(null, master);
    return { saved: true };
  });
}
