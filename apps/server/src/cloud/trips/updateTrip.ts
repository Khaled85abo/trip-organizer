import { updateTripInputSchema, utcToZonedDate, zonedDateToUtc } from '@trip-organizer/shared';
import { assign } from '../activities/activities';
import { assertWritable, master, organizerAccess, requireUser } from '../context';
import { invalid, parseInput } from '../errors';
import type { ParseSdk } from '../types';

/**
 * Edits a trip's details, theme and settings, with dates in the same form as
 * `createTrip`: calendar dates in the trip's time zone.
 */
export function registerUpdateTrip(Parse: ParseSdk) {
  Parse.Cloud.define('updateTrip', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(updateTripInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    // An archived trip changes only once reopened (S20; security-review-2.md, S37).
    assertWritable(trip);

    const timeZone = input.timeZone ?? (trip.get('timeZone') as string);
    const oldZone = trip.get('timeZone') as string;
    const startDate = input.startDate ?? utcToZonedDate(trip.get('startDate') as Date, oldZone);
    const endDate = input.endDate ?? utcToZonedDate(trip.get('endDate') as Date, oldZone);
    if (endDate < startDate) throw invalid('endDate: The trip cannot end before it starts');

    trip.set({
      startDate: zonedDateToUtc(startDate, timeZone),
      endDate: zonedDateToUtc(endDate, timeZone),
      timeZone,
    });
    if (input.title) trip.set('title', input.title);
    if (input.theme) {
      // The accent comes from the cover photo (setTripCover); a settings save keeps it.
      const accent = (trip.get('theme') as { accent?: string } | undefined)?.accent;
      const { accent: _ignored, ...theme } = input.theme;
      trip.set('theme', { ...theme, ...(accent ? { accent } : {}) });
    }
    if (input.settings) trip.set('settings', input.settings);
    if (input.description !== undefined) assign(trip, 'description', input.description);
    if (input.destination !== undefined) assign(trip, 'destination', input.destination);
    if (input.emoji !== undefined) assign(trip, 'emoji', input.emoji || null);
    await trip.save(null, master);
    return { tripId: trip.id };
  });
}
