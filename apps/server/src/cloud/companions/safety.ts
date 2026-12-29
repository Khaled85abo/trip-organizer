import {
  answerSafetyCheckInputSchema,
  guideRoles,
  isGuideRole,
  isOrganizerRole,
  pickText,
  safetyCheckIdInputSchema,
  startSafetyCheckInputSchema,
  tripRoleName,
  type EmergencyContact,
  type TranslatableText,
  type TripConsent,
  type TripMemberRole,
} from '@trip-organizer/shared';
import {
  assertWritable,
  audit,
  firstNameOf,
  keyedLock,
  master,
  objectAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { guideMembers, openHelpRequest } from '../dayOf/help';
import { notify } from '../notify';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The safety check (docs/plans/day-companions.md, section 6). An organizer or
 * a group guide asks everyone "Are you safe?"; each phone shows the question
 * full screen until answered. *I need help* opens a help request with the
 * member's location if they allow it. Organizers and guides see the list,
 * and whoever may start a check may close it. They see the list
 * fill: needs help, no answer yet (with a phone the member shares, and their
 * emergency contact for organizers when consented), safe. The check and its
 * answers are deleted two days after it closes.
 */
const DAY = 86_400_000;
/** An open check is kept at most this long if nobody closes it. */
const OPEN_FOR_MS = 7 * DAY;
const KEEP_AFTER_CLOSE_MS = 2 * DAY;

async function answerAcl(Parse: ParseSdk, trip: ParseObject, user: ParseUser) {
  const acl = new Parse.ACL();
  acl.setReadAccess(user, true);
  acl.setRoleReadAccess(tripRoleName(trip.id!, 'organizers'), true);
  for (const guide of await guideMembers(Parse, trip)) {
    const u = guide.get('user') as ParseUser | undefined;
    if (u) acl.setReadAccess(u, true);
  }
  return acl;
}

export function registerSafety(Parse: ParseSdk, deps: CloudDeps) {
  // Two guides tapping "start" together: one check. The lock serves one server;
  // the unique index on `openTrip` serves several.
  const lock = keyedLock();
  Parse.Cloud.define('startSafetyCheck', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(startSafetyCheckInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    if (!isGuideRole(access.role))
      throw forbidden('Only organizers and guides can start a safety check.');
    assertWritable(access.trip);
    const release = await lock(`safety:${access.trip.id}`);
    const check = new Parse.Object('SafetyCheck');
    try {
      const open = await new Parse.Query('SafetyCheck')
        .equalTo('trip', access.trip)
        .equalTo('status', 'open')
        .first(master);
      if (open) throw invalid('SAFETY_CHECK_OPEN');
      const now = new Date();
      check.set({
        trip: access.trip,
        startedBy: access.member,
        startedByName: firstNameOf(access.member),
        status: 'open',
        openTrip: access.trip.id,
        purgeAt: new Date(now.getTime() + OPEN_FOR_MS),
      });
      if (input.message) check.set('message', input.message);
      check.setACL(tripAcl(Parse, access.trip.id!));
      await check.save(null, master).catch((err: { code?: number }) => {
        throw err.code === Parse.Error.DUPLICATE_VALUE ? invalid('SAFETY_CHECK_OPEN') : err;
      });
    } finally {
      release();
    }

    const members = await new Parse.Query('TripMember')
      .equalTo('trip', access.trip)
      .notEqualTo('rsvp', 'no')
      .include('user')
      .limit(1000)
      .find(master);
    const title = access.trip.get('title') as TranslatableText;
    await notify(Parse, deps, {
      users: members
        .filter((m) => m.id !== access.member.id)
        .map((m) => m.get('user') as ParseUser | undefined),
      trip: access.trip,
      kind: 'safety_check',
      payload: { name: firstNameOf(access.member), checkId: check.id },
      email: {
        kind: 'safetyCheck',
        path: `/trips/${access.trip.id}`,
        params: (locale) => ({
          trip: pickText(title, locale),
          name: firstNameOf(access.member),
          message: input.message ?? '',
        }),
      },
    });
    return { checkId: check.id };
  });

  Parse.Cloud.define('answerSafetyCheck', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(answerSafetyCheckInputSchema, request.params);
    const {
      object: check,
      member,
      trip,
    } = await objectAccess(Parse, 'SafetyCheck', input.checkId, user);
    if (check.get('status') !== 'open') throw invalid('SAFETY_CHECK_CLOSED');

    const existing = await new Parse.Query('SafetyAnswer')
      .equalTo('check', check)
      .equalTo('tripMember', member)
      .first(master);
    const answer = existing ?? new Parse.Object('SafetyAnswer');
    answer.set({
      trip,
      check,
      tripMember: member,
      name: firstNameOf(member),
      answer: input.answer,
      at: new Date(),
      purgeAt: check.get('purgeAt') as Date,
    });
    if (input.answer === 'help') {
      const help = await openHelpRequest(Parse, deps, user, {
        tripId: trip.id!,
        kind: 'other',
        message: (check.get('message') as string | undefined) ?? undefined,
        ...(input.location ? { location: input.location, shareMinutes: 60 } : {}),
      });
      answer.set(
        'helpRequest',
        Parse.Object.extend('HelpRequest').createWithoutData(help.requestId),
      );
    } else {
      answer.unset('helpRequest');
    }
    answer.setACL(await answerAcl(Parse, trip, user));
    await answer.save(null, master);
    return { answer: input.answer };
  });

  Parse.Cloud.define('closeSafetyCheck', async (request) => {
    const user = requireUser(Parse, request.user);
    const { checkId } = parseInput(safetyCheckIdInputSchema, request.params);
    const { object: check, role } = await objectAccess(Parse, 'SafetyCheck', checkId, user);
    if (!isGuideRole(role)) throw forbidden('Only organizers and guides can close a safety check.');
    if (check.get('status') !== 'open') return { closed: true };
    const now = new Date();
    const purgeAt = new Date(now.getTime() + KEEP_AFTER_CLOSE_MS);
    check.set({ status: 'closed', closedAt: now, purgeAt });
    check.unset('openTrip');
    await check.save(null, master);
    const answers = await new Parse.Query('SafetyAnswer')
      .equalTo('check', check)
      .limit(1000)
      .find(master);
    for (const a of answers) a.set('purgeAt', purgeAt);
    if (answers.length) await Parse.Object.saveAll(answers, master);
    return { closed: true };
  });

  /** The list for organizers and guides: who needs help, who has not answered, who is safe. */
  Parse.Cloud.define('safetyCheckStatus', async (request) => {
    const user = requireUser(Parse, request.user);
    const { checkId } = parseInput(safetyCheckIdInputSchema, request.params);
    const { object: check, role, trip } = await objectAccess(Parse, 'SafetyCheck', checkId, user);
    if (!isGuideRole(role)) throw forbidden('Only organizers and guides see the list.');
    const organizer = isOrganizerRole(role as TripMemberRole);
    const [members, answers] = await Promise.all([
      new Parse.Query('TripMember')
        .equalTo('trip', trip)
        .notEqualTo('rsvp', 'no')
        .limit(1000)
        .find(master),
      new Parse.Query('SafetyAnswer').equalTo('check', check).limit(1000).find(master),
    ]);
    const answerOf = new Map(answers.map((a) => [(a.get('tripMember') as ParseObject).id!, a]));
    const missing = members.filter(
      (m) => !answerOf.has(m.id!) && m.id !== (check.get('startedBy') as ParseObject).id,
    );
    const privateRows =
      organizer && missing.length
        ? await new Parse.Query('TripMemberPrivate')
            .containedIn('tripMember', missing)
            .limit(1000)
            .find(master)
        : [];
    const contactOf = new Map(
      privateRows.map((r) => {
        const consent = r.get('consent') as TripConsent | undefined;
        const shared = consent?.organizers && !consent.withdrawnAt;
        return [
          (r.get('tripMember') as ParseObject).id!,
          shared ? ((r.get('emergencyContact') as EmergencyContact | undefined) ?? null) : null,
        ];
      }),
    );
    if (privateRows.length)
      await audit(Parse, {
        trip,
        actorType: 'user',
        actor: user.id,
        action: 'private.read',
        target: 'safetyCheckStatus',
      });
    const person = (m: ParseObject) => ({
      memberId: m.id!,
      name: (m.get('displayName') as string | undefined) || firstNameOf(m),
      role: m.get('role') as string,
      guide: (guideRoles as readonly string[]).includes(m.get('role') as string),
    });
    return {
      status: check.get('status'),
      safe: members
        .filter((m) => answerOf.get(m.id!)?.get('answer') === 'safe')
        .map((m) => ({ ...person(m), at: (answerOf.get(m.id!)!.get('at') as Date).toISOString() })),
      help: members
        .filter((m) => answerOf.get(m.id!)?.get('answer') === 'help')
        .map((m) => ({
          ...person(m),
          at: (answerOf.get(m.id!)!.get('at') as Date).toISOString(),
          requestId:
            (answerOf.get(m.id!)!.get('helpRequest') as ParseObject | undefined)?.id ?? null,
        })),
      noAnswer: missing.map((m) => ({
        ...person(m),
        phone: (m.get('contact') as { phone?: string } | undefined)?.phone ?? null,
        emergencyContact: contactOf.get(m.id!) ?? null,
      })),
    };
  });
}
