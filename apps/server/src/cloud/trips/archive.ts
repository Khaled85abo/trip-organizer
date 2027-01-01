import { setTripArchivedInputSchema, type TripStatus } from '@trip-organizer/shared';
import { audit, findAll, master, organizerAccess, requireUser, type ParseObject } from '../context';
import { parseInput } from '../errors';
import type { ParseSdk } from '../types';

/**
 * Archiving (docs/04-features.md#archive-and-memories). A trip is archived 14
 * days after its last day (the worker), or now by an organizer. Archived is a
 * keepsake: members read everything and can still add photos and videos; plans,
 * answers, invitations, partner links, help and shared locations are closed.
 * Nothing is deleted but the passwords of the steps' networks. Reopening puts it back by its dates, for 14 more days.
 */
const DAY = 24 * 3600_000;

/** The status a trip's dates give it, for a reopened trip. */
export function statusByDates(trip: ParseObject, now: Date): TripStatus {
  if ((trip.get('startDate') as Date).getTime() > now.getTime()) return 'planning';
  if ((trip.get('endDate') as Date).getTime() + DAY > now.getTime()) return 'live';
  return 'wrapped';
}

/** A trip that is over needs nobody's Wi-Fi password any more (docs/plans/close-at-hand.md, section 4). */
export async function forgetWifi(Parse: ParseSdk, trips: ParseObject[]) {
  if (!trips.length) return;
  const steps = await findAll(
    new Parse.Query('Activity').containedIn('trip', trips).exists('wifi'),
  );
  for (const step of steps) step.unset('wifi');
  await Parse.Object.saveAll(steps, master);
}

export function registerArchive(Parse: ParseSdk) {
  Parse.Cloud.define('setTripArchived', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(setTripArchivedInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    const now = new Date();
    if (input.archived) {
      trip.set({ status: 'archived', archivedAt: now });
      trip.unset('reopenedAt');
    } else {
      trip.set({ status: statusByDates(trip, now), reopenedAt: now });
      trip.unset('archivedAt');
    }
    await trip.save(null, master);
    if (input.archived) await forgetWifi(Parse, [trip]);
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id!,
      action: input.archived ? 'archive' : 'reopen',
      target: 'trip',
    });
    return { status: trip.get('status') as TripStatus };
  });
}
