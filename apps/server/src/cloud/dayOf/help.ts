import {
  askForHelpInputSchema,
  guideRoles,
  helpRequestIdInputSchema,
  isGuideRole,
  LOCATION_UPDATE_SECONDS,
  pickText,
  tripRoleName,
  updateHelpLocationInputSchema,
  type HelpKind,
  type Language,
  type SharedLocation,
  type TranslatableText,
  type TripMemberRole,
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
import { activityOfTrip } from '../media/photos';

/**
 * Help from the trip's guides (docs/04-features.md#help-and-location-sharing).
 * A member asks; the organizers and group guides are told at once (in the app
 * and by email) and see the request, with the member's live location while
 * they share it. Only the member, the organizers and the guides can read it.
 */
const PURGE_AFTER_MS = 2 * 24 * 3600_000;

const reasons: Record<Language, Record<HelpKind, string>> = {
  en: { lost: 'they are lost', ticket: 'help with a ticket', other: 'something else' },
  sv: { lost: 'de har gått vilse', ticket: 'hjälp med en biljett', other: 'något annat' },
  ar: { lost: 'ضلّ الطريق', ticket: 'مساعدة في تذكرة', other: 'أمر آخر' },
};

/** The trip's organizers and group guides, with their users. */
export async function guideMembers(Parse: ParseSdk, trip: ParseObject) {
  return new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .containedIn('role', [...guideRoles])
    .include('user')
    .limit(100)
    .find(master);
}

/** Readable by the member who asked, the organizers role and every group guide. */
async function helpAcl(Parse: ParseSdk, trip: ParseObject, asker: ParseUser) {
  const acl = new Parse.ACL();
  acl.setReadAccess(asker, true);
  acl.setRoleReadAccess(tripRoleName(trip.id!, 'organizers'), true);
  for (const guide of await guideMembers(Parse, trip)) {
    const user = guide.get('user') as ParseUser | undefined;
    if (user) acl.setReadAccess(user, true);
  }
  return acl;
}

function stamp(location: SharedLocation, now: Date) {
  return { ...location, at: now.toISOString() };
}

const firstName = (member: ParseObject) => firstNameOf(member);

export function registerHelp(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('askForHelp', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(askForHelpInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    assertWritable(access.trip);
    const activity = input.activityId
      ? await activityOfTrip(Parse, input.tripId, input.activityId)
      : undefined;
    const now = new Date();

    // One open request per member and kind: asking again updates it.
    const existing = await new Parse.Query('HelpRequest')
      .equalTo('trip', access.trip)
      .equalTo('tripMember', access.member)
      .equalTo('kind', input.kind)
      .equalTo('status', 'open')
      .first(master);
    const help = existing ?? new Parse.Object('HelpRequest');
    help.set({
      trip: access.trip,
      tripMember: access.member,
      name: firstName(access.member),
      kind: input.kind,
      status: 'open',
      purgeAt: new Date(now.getTime() + PURGE_AFTER_MS),
    });
    if (activity) help.set('activity', activity);
    for (const key of ['message', 'phone'] as const) {
      if (input[key]) help.set(key, input[key]);
    }
    if (input.location) {
      help.set('location', stamp(input.location, now));
      if (input.shareMinutes)
        help.set('sharingUntil', new Date(now.getTime() + input.shareMinutes * 60_000));
      else help.unset('sharingUntil');
    }
    help.setACL(await helpAcl(Parse, access.trip, user));
    await help.save(null, master);

    if (!existing) {
      const guides = (await guideMembers(Parse, access.trip)).filter(
        (g) => g.id !== access.member.id,
      );
      const title = access.trip.get('title') as TranslatableText;
      await notify(Parse, deps, {
        users: guides.map((g) => g.get('user') as ParseUser | undefined),
        trip: access.trip,
        kind: 'help_requested',
        payload: { name: firstName(access.member), helpKind: input.kind, requestId: help.id },
        email: {
          kind: 'helpRequested',
          path: `/trips/${access.trip.id}/map?help=${help.id}`,
          params: (locale) => ({
            trip: pickText(title, locale),
            name: firstName(access.member),
            reason: reasons[locale][input.kind],
            message: input.message ?? '',
          }),
        },
      });
    }
    return { requestId: help.id, sharingUntil: help.get('sharingUntil') ?? null };
  });

  Parse.Cloud.define('updateHelpLocation', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(updateHelpLocationInputSchema, request.params);
    const { object: help, member } = await objectAccess(
      Parse,
      'HelpRequest',
      input.requestId,
      user,
    );
    if ((help.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the member who asked can share their location.');
    const now = new Date();
    const until = help.get('sharingUntil') as Date | undefined;
    if (help.get('status') !== 'open' || !until || until <= now) throw invalid('SHARING_ENDED');
    const last = help.get('location') as { at?: string } | undefined;
    // A phone may report every second; guides need far fewer updates than that.
    if (last?.at && now.getTime() - Date.parse(last.at) < LOCATION_UPDATE_SECONDS * 1000)
      return { stored: false, sharingUntil: until };
    help.set('location', stamp(input.location, now));
    help.set('purgeAt', new Date(now.getTime() + PURGE_AFTER_MS));
    await help.save(null, master);
    return { stored: true, sharingUntil: until };
  });

  /** The member stops sharing: the location is removed, the request stays open. */
  Parse.Cloud.define('stopSharingLocation', async (request) => {
    const user = requireUser(Parse, request.user);
    const { requestId } = parseInput(helpRequestIdInputSchema, request.params);
    const { object: help, member } = await objectAccess(Parse, 'HelpRequest', requestId, user);
    if ((help.get('tripMember') as ParseObject).id !== member.id)
      throw forbidden('Only the member who shares can stop sharing.');
    help.unset('location');
    help.unset('sharingUntil');
    await help.save(null, master);
    return { stopped: true };
  });

  /** "I'm fine now" from the member, or "Sorted" from a guide. Removes the location. */
  Parse.Cloud.define('resolveHelpRequest', async (request) => {
    const user = requireUser(Parse, request.user);
    const { requestId } = parseInput(helpRequestIdInputSchema, request.params);
    const {
      object: help,
      member,
      role,
    } = await objectAccess(Parse, 'HelpRequest', requestId, user);
    const own = (help.get('tripMember') as ParseObject).id === member.id;
    if (!own && !isGuideRole(role as TripMemberRole))
      throw forbidden('Only the member or a guide can close a help request.');
    const now = new Date();
    help.set({
      status: 'resolved',
      resolvedAt: now,
      resolvedBy: member,
      purgeAt: new Date(now.getTime() + PURGE_AFTER_MS),
    });
    help.unset('location');
    help.unset('sharingUntil');
    await help.save(null, master);
    return { resolved: true };
  });
}
