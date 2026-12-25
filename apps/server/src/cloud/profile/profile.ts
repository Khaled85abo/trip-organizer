import {
  CONSENT_VERSION,
  consentInputSchema,
  normalizeConsent,
  objectIdSchema,
  pickText,
  toSnapshot,
  travelProfileSchema,
  type TranslatableText,
  type TravelProfile,
  type TripConsent,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { assign } from '../activities/activities';
import {
  master,
  organizerUsers,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { parseInput } from '../errors';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';
import { refreshSharedContacts } from '../directory';

/**
 * The travel profile and per-trip consent
 * (docs/07-data-model.md#travelprofile, docs/08-privacy-and-security.md#consent).
 * The profile is the member's own. A trip sees a snapshot of it, and only
 * while the member's consent for that trip is active.
 */
export async function loadProfile(Parse: ParseSdk, user: ParseUser) {
  return new Parse.Query('TravelProfile').equalTo('owner', user).first(master);
}

export function profileData(row: ParseObject | undefined): Partial<TravelProfile> {
  if (!row) return {};
  const parsed = travelProfileSchema.safeParse({
    dietType: row.get('dietType') ?? undefined,
    dietNote: row.get('dietNote') ?? undefined,
    allergies: row.get('allergies') ?? undefined,
    intolerances: row.get('intolerances') ?? undefined,
    alcohol: row.get('alcohol') ?? undefined,
    accessibility: row.get('accessibility') ?? undefined,
    emergencyContact: row.get('emergencyContact') ?? undefined,
    phone: row.get('phone') ?? undefined,
  });
  return parsed.success ? parsed.data : {};
}

/** Applies consent to a trip's private row: the snapshot exists only while organizers may see it. */
function applyConsent(row: ParseObject, consent: TripConsent, profile: Partial<TravelProfile>) {
  row.set('consent', consent);
  const active = consent.organizers && !consent.withdrawnAt;
  assign(row, 'profileSnapshot', active ? toSnapshot(profile) : undefined);
  assign(
    row,
    'emergencyContact',
    active && consent.shareEmergencyContact ? profile.emergencyContact : undefined,
  );
}

/** Copies the profile into every trip where the member has active consent and data is not purged. */
async function syncSnapshots(Parse: ParseSdk, user: ParseUser, profile: Partial<TravelProfile>) {
  const memberships = await new Parse.Query('TripMember')
    .equalTo('user', user)
    .include('trip')
    .limit(1000)
    .find(master);
  const live = memberships.filter((m) => {
    const trip = m.get('trip') as ParseObject | undefined;
    return trip && trip.get('status') !== 'archived' && !trip.get('purgedAt');
  });
  if (!live.length) return;
  const rows = await new Parse.Query('TripMemberPrivate')
    .containedIn('tripMember', live)
    .equalTo('consent.organizers', true)
    .limit(1000)
    .find(master);
  for (const row of rows) applyConsent(row, row.get('consent') as TripConsent, profile);
  await Parse.Object.saveAll(rows, master);
}

export function registerProfile(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('saveTravelProfile', async (request) => {
    const user = requireUser(Parse, request.user);
    const profile = parseInput(travelProfileSchema, request.params);
    const row = (await loadProfile(Parse, user)) ?? new Parse.Object('TravelProfile');
    row.set({
      owner: user,
      dietType: profile.dietType,
      allergies: profile.allergies,
      intolerances: profile.intolerances,
      alcohol: profile.alcohol,
      accessibility: profile.accessibility,
    });
    assign(row, 'dietNote', profile.dietNote);
    assign(row, 'emergencyContact', profile.emergencyContact);
    assign(row, 'phone', profile.phone);
    const acl = new Parse.ACL();
    acl.setReadAccess(user, true);
    row.setACL(acl);
    await row.save(null, master);
    await syncSnapshots(Parse, user, profile);
    await refreshSharedContacts(Parse, user);
    return { profileId: row.id };
  });

  /**
   * The caller's own consent on a trip. The private row is master-only, so
   * members read theirs here (docs/plans/security-review.md, S9).
   */
  Parse.Cloud.define('myTripConsent', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.strictObject({ tripId: objectIdSchema }), request.params);
    const { member } = await tripAccess(Parse, tripId, user);
    const row = await new Parse.Query('TripMemberPrivate')
      .equalTo('tripMember', member)
      .select('consent')
      .first(master);
    return { consent: (row?.get('consent') as TripConsent | undefined) ?? null };
  });

  Parse.Cloud.define('setConsent', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(consentInputSchema, request.params);
    const { trip, member } = await tripAccess(Parse, input.tripId, user);
    const row = await new Parse.Query('TripMemberPrivate')
      .equalTo('tripMember', member)
      .first(master);
    if (!row) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Membership not found.');

    const before = row.get('consent') as TripConsent | undefined;
    const now = new Date().toISOString();
    const normalized = normalizeConsent(input);
    const consent: TripConsent = {
      ...normalized,
      shareEmergencyContact: input.shareEmergencyContact,
      version: CONSENT_VERSION,
      givenAt:
        before?.givenAt && before.organizers === normalized.organizers ? before.givenAt : now,
      ...(before?.organizers && !normalized.organizers ? { withdrawnAt: now } : {}),
    };
    const purged = Boolean(trip.get('purgedAt'));
    applyConsent(row, consent, purged ? {} : profileData(await loadProfile(Parse, user)));
    if (purged) {
      row.unset('profileSnapshot');
      row.unset('emergencyContact');
    }
    await row.save(null, master);

    if (before?.organizers && !consent.organizers) {
      const tripTitle = trip.get('title') as TranslatableText;
      const name = (member.get('displayName') as string) || '—';
      await notify(Parse, deps, {
        users: await organizerUsers(Parse, trip),
        trip,
        kind: 'consent_withdrawn',
        payload: { name, trip: tripTitle, tripId: trip.id },
        email: {
          kind: 'consentWithdrawn',
          path: `/trips/${trip.id}/dashboard`,
          params: (locale) => ({ name, trip: pickText(tripTitle, locale) }),
        },
      });
    }
    return { consent };
  });
}
