import {
  facilityNeeds,
  needsOf,
  objectIdSchema,
  type FacilityNeed,
  type ProfileSnapshot,
  type TripConsent,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { audit, master, organizerAccess, requireUser } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Facilities (docs/04-features.md#facilities-for-access-and-health). The
 * facilities themselves live on activities and in the trip's settings, saved
 * with them. This function tells organizers how many travelling members need
 * what, so the plan can point at steps that do not say yet. It returns counts
 * only (never who), from snapshots members shared with the organizers.
 */
export function registerFacilities(Parse: ParseSdk, _deps: CloudDeps) {
  Parse.Cloud.define('facilityNeeds', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.strictObject({ tripId: objectIdSchema }), request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const members = await new Parse.Query('TripMember')
      .equalTo('trip', trip)
      .notEqualTo('rsvp', 'no')
      .limit(1000)
      .find(master);
    const rows = await new Parse.Query('TripMemberPrivate')
      .containedIn('tripMember', members)
      .select('consent', 'profileSnapshot', 'tripMember')
      .limit(1000)
      .find(master);
    const needs = Object.fromEntries(facilityNeeds.map((n) => [n, 0])) as Record<
      FacilityNeed,
      number
    >;
    let withNeeds = 0;
    for (const row of rows) {
      if (!(row.get('consent') as TripConsent | undefined)?.organizers) continue;
      const snapshot = row.get('profileSnapshot') as ProfileSnapshot | undefined;
      const mine = needsOf(snapshot?.accessibility);
      if (mine.length) withNeeds += 1;
      for (const need of mine) needs[need] += 1;
    }
    // Read from what members shared with the organizers: audited like every
    // such read (docs/plans/security-review.md S9; security-review-2.md S45).
    await audit(Parse, {
      trip,
      actorType: 'user',
      actor: user.id,
      action: 'private.read',
      target: 'facilities',
    });
    return { needs, withNeeds, travelling: members.length };
  });
}
