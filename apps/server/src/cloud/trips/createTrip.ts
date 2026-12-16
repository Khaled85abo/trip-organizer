import { createTripInputSchema, defaultTripSettings, zonedDateToUtc } from '@trip-organizer/shared';
import { mayStartTrips } from '../admin/organizers';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { addTripMember, createTripRoles } from './membership';

const master = { useMasterKey: true } as const;

/**
 * Creates a trip with its per-trip roles and the creator as owner. Trips are
 * never created directly through the REST API (the CLP refuses it), so every
 * trip has its roles and ACL from the start.
 *
 * Only the organizers an administrator lists start trips, and the
 * administrators themselves (`mayStartTrips`, docs/plans/security-review.md S11).
 */
export function registerCreateTrip(Parse: ParseSdk, { logger, config }: CloudDeps) {
  Parse.Cloud.define('createTrip', async (request) => {
    const user = request.user;
    if (!user) throw new Parse.Error(Parse.Error.INVALID_SESSION_TOKEN, 'Sign in first.');
    const input = parseInput(createTripInputSchema, request.params);
    if (!(await mayStartTrips(Parse, config, user)))
      throw forbidden('Only organizers can start a trip.');

    const trip = new Parse.Object('Trip');
    trip.set({
      title: input.title,
      startDate: zonedDateToUtc(input.startDate, input.timeZone),
      endDate: zonedDateToUtc(input.endDate, input.timeZone),
      timeZone: input.timeZone,
      theme: input.theme,
      status: 'draft',
      owner: user,
      settings: defaultTripSettings,
      guestCounter: 0,
      ...(input.emoji ? { emoji: input.emoji } : {}),
      ...(input.destination ? { destination: input.destination } : {}),
    });
    // Nobody can read the trip until its roles exist.
    trip.setACL(new Parse.ACL());
    await trip.save(null, master);

    let roles: Awaited<ReturnType<typeof createTripRoles>> | undefined;
    try {
      roles = await createTripRoles(Parse, trip);
      const acl = new Parse.ACL();
      acl.setRoleReadAccess(roles.members, true);
      acl.setRoleWriteAccess(roles.organizers, true);
      trip.setACL(acl);
      trip.set({ organizersRole: roles.organizers, membersRole: roles.members });
      await trip.save(null, master);
      await addTripMember(Parse, { trip, user, role: 'owner', rsvp: 'yes' });
    } catch (err) {
      logger.error({ err, tripId: trip.id }, 'createTrip failed; rolling back');
      await Promise.allSettled([
        trip.destroy(master),
        roles?.organizers.destroy(master),
        roles?.members.destroy(master),
      ]);
      throw err;
    }

    return { tripId: trip.id };
  });
}
