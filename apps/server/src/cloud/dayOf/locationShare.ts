import {
  locationShareIdInputSchema,
  LOCATION_UPDATE_SECONDS,
  shareLocationInputSchema,
  tripRoleName,
  updateLocationShareInputSchema,
  type LocationAudience,
  type SharedLocation,
} from '@trip-organizer/shared';
import {
  assertWritable,
  firstNameOf,
  master,
  objectAccess,
  type ParseObject,
  type ParseUser,
  requireUser,
  tripAccess,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';
import { guideMembers } from './help';

/**
 * Sharing a location with guides or members (docs/04-features.md#sharing-a-location).
 * The member picks who sees it (the guides, everyone on the trip, or chosen
 * members) and for how long. The ACL names exactly that audience. Only the
 * latest position is stored; stopping deletes the share, and MongoDB removes
 * a forgotten one shortly after its time is up.
 */
const PURGE_GRACE_MS = 10 * 60_000;

async function audienceAcl(
  Parse: ParseSdk,
  trip: ParseObject,
  owner: ParseUser,
  audience: LocationAudience,
  chosen: ParseObject[],
) {
  const acl = new Parse.ACL();
  acl.setReadAccess(owner, true);
  if (audience.everyone) acl.setRoleReadAccess(tripRoleName(trip.id!, 'members'), true);
  if (audience.guides) {
    acl.setRoleReadAccess(tripRoleName(trip.id!, 'organizers'), true);
    for (const guide of await guideMembers(Parse, trip)) {
      const user = guide.get('user') as ParseUser | undefined;
      if (user) acl.setReadAccess(user, true);
    }
  }
  for (const member of chosen) {
    const user = member.get('user') as ParseUser | undefined;
    if (user) acl.setReadAccess(user, true);
  }
  return acl;
}

const stamp = (location: SharedLocation, now: Date) => ({ ...location, at: now.toISOString() });

export function registerLocationShare(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('shareLocation', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(shareLocationInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);

    // Chosen members must be on this trip; sharing with oneself means nothing.
    const ids = [...new Set(input.audience.members)].filter((id) => id !== access.member.id);
    const chosen = ids.length
      ? await new Parse.Query('TripMember')
          .equalTo('trip', access.trip)
          .containedIn('objectId', ids)
          .include('user')
          .limit(200)
          .find(master)
      : [];
    if (chosen.length !== ids.length) throw forbidden('Share only with members of this trip.');
    const audience = { ...input.audience, members: chosen.map((m) => m.id!) };
    if (!audience.guides && !audience.everyone && !audience.members.length)
      throw invalid('audience: Choose who sees your location');

    const now = new Date();
    const until = new Date(now.getTime() + input.minutes * 60_000);
    const existing = await new Parse.Query('LocationShare')
      .equalTo('trip', access.trip)
      .equalTo('tripMember', access.member)
      .first(master);
    const before = new Set(
      ((existing?.get('audience') as LocationAudience | undefined)?.members ?? []).filter(
        () => existing && (existing.get('sharingUntil') as Date) > now,
      ),
    );
    const share = existing ?? new Parse.Object('LocationShare');
    share.set({
      trip: access.trip,
      tripMember: access.member,
      name: firstNameOf(access.member),
      audience,
      location: stamp(input.location, now),
      sharingUntil: until,
      purgeAt: new Date(until.getTime() + PURGE_GRACE_MS),
    });
    share.setACL(await audienceAcl(Parse, access.trip, user, audience, chosen));
    await share.save(null, master);

    // Chosen members hear about it once, in the app. Guides and "everyone"
    // see it on the map without a notification for each share.
    const told = chosen.filter((m) => !before.has(m.id!));
    if (told.length)
      await notify(Parse, deps, {
        users: told.map((m) => m.get('user') as ParseUser | undefined),
        trip: access.trip,
        kind: 'location_shared',
        payload: {
          name: firstNameOf(access.member),
          shareId: share.id,
          tripId: access.trip.id,
          until: until.toISOString(),
        },
      });
    return { shareId: share.id, sharingUntil: until.toISOString(), audience };
  });

  Parse.Cloud.define('updateLocationShare', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(updateLocationShareInputSchema, request.params);
    const { object: share, member } = await objectAccess(
      Parse,
      'LocationShare',
      input.shareId,
      user,
    );
    if ((share.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the member who shares can move their location.');
    const now = new Date();
    const until = share.get('sharingUntil') as Date;
    if (until <= now) throw invalid('SHARING_ENDED');
    const last = share.get('location') as { at?: string } | undefined;
    // A phone may report every second; the others need far fewer updates than that.
    if (last?.at && now.getTime() - Date.parse(last.at) < LOCATION_UPDATE_SECONDS * 1000)
      return { stored: false, sharingUntil: until.toISOString() };
    share.set('location', stamp(input.location, now));
    await share.save(null, master);
    return { stored: true, sharingUntil: until.toISOString() };
  });

  /** Stops sharing: the share and its position are deleted. */
  Parse.Cloud.define('endLocationShare', async (request) => {
    const user = requireUser(Parse, request.user);
    const { shareId } = parseInput(locationShareIdInputSchema, request.params);
    const { object: share, member } = await objectAccess(Parse, 'LocationShare', shareId, user);
    if ((share.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the member who shares can stop sharing.');
    await share.destroy(master);
    return { ended: true };
  });
}
