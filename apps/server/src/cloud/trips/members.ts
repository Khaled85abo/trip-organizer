import {
  invitableRoles,
  isGuideRole,
  isOrganizerRole,
  objectIdSchema,
  tripRoleName,
  type StoredFile,
  type TripMemberRole,
} from '@trip-organizer/shared';
import { z } from 'zod';
import {
  audit,
  findAll,
  master,
  organizerAccess,
  requireUser,
  tripAccess,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { purgeMemberChat } from '../chat';
import { deleteStoredFiles, storedFilesOf } from '../files/files';
import { removeFromPod } from '../pods/pods';
import { forgetInBook } from '../prepared/book';
import { forgetInSoundtrack } from '../company/soundtrack';
import { forgetInRollCalls } from '../prepared/rollCall';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Who is on a trip, and with what role (docs/02-roles-and-permissions.md):
 * organizers remove members and change roles, the owner hands the trip over,
 * and anyone but the owner can leave. Removing someone deletes everything
 * that is theirs on the trip: membership, private row (needs, contacts),
 * answers, choices, pod places and the pods they started, their photos and
 * personal documents, help requests and shared locations, their chat messages
 * and their line to the organizers, their meal checks, safety answers,
 * postcards and passport stamps (what they claimed to bring is freed); and takes them out
 * of every ACL of the trip (docs/plans/security-review.md, S7).
 */

/** Classes whose rows belong to one trip and may name a user in their ACL. */
const TRIP_CLASSES = [
  'TripMember',
  'TripMemberPrivate',
  'Activity',
  'Action',
  'ActionResponse',
  'Choice',
  'Partner',
  'Pod',
  'PodMember',
  'ChangeLog',
  'Notification',
  'Photo',
  'Document',
  'HelpRequest',
  'LocationShare',
  'ChatRead',
  'MealCheck',
  'SafetyAnswer',
  'StepSkip',
  'MoodAnswer',
  'MealKeep',
  'Receipt',
] as const;

const memberInput = z.strictObject({ tripId: objectIdSchema, memberId: objectIdSchema });

async function memberOf(Parse: ParseSdk, trip: ParseObject, memberId: string) {
  const member = await new Parse.Query('TripMember')
    .include('user')
    .get(memberId, master)
    .catch(() => null);
  if (!member || (member.get('trip') as ParseObject).id !== trip.id)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
  return member;
}

async function tripRole(Parse: ParseSdk, trip: ParseObject, which: 'organizers' | 'members') {
  const role = await new Parse.Query(Parse.Role)
    .equalTo('name', tripRoleName(trip.id!, which))
    .first(master);
  if (!role) throw new Error(`Trip ${trip.id} has no ${which} role`);
  return role;
}

/** Puts a user in the trip role that matches a member role (organizers inherit members). */
async function moveToRole(
  Parse: ParseSdk,
  trip: ParseObject,
  user: ParseUser,
  from: TripMemberRole,
  to: TripMemberRole,
) {
  if (isOrganizerRole(from) === isOrganizerRole(to)) return;
  const leave = await tripRole(Parse, trip, isOrganizerRole(from) ? 'organizers' : 'members');
  const join = await tripRole(Parse, trip, isOrganizerRole(to) ? 'organizers' : 'members');
  leave.getUsers().remove(user);
  join.getUsers().add(user);
  await Parse.Object.saveAll([leave, join], master);
}

/** Takes a user's name out of the ACLs of a trip's rows; with `only`, of just those rows. */
async function scrubAcls(
  Parse: ParseSdk,
  trip: ParseObject,
  user: ParseUser,
  only?: (className: string, row: ParseObject) => boolean,
) {
  for (const className of TRIP_CLASSES) {
    const changed: ParseObject[] = [];
    await new Parse.Query(className).equalTo('trip', trip).each((row) => {
      const acl = row.getACL();
      if (!acl || (!acl.getReadAccess(user.id!) && !acl.getWriteAccess(user.id!))) return;
      if (only && !only(className, row)) return;
      acl.setReadAccess(user.id!, false);
      acl.setWriteAccess(user.id!, false);
      row.setACL(acl);
      changed.push(row);
    }, master);
    if (changed.length) await Parse.Object.saveAll(changed, master);
  }
}

/**
 * A guide no more: open help requests and shared locations named them as a
 * guide, not as themselves. Rows that chose them in person keep them.
 */
async function revokeGuideAccess(
  Parse: ParseSdk,
  trip: ParseObject,
  member: ParseObject,
  user: ParseUser,
) {
  await scrubAcls(Parse, trip, user, (className, row) => {
    if (className === 'HelpRequest' || className === 'SafetyAnswer')
      return (row.get('tripMember') as ParseObject).id !== member.id;
    if (className === 'LocationShare') {
      const audience = (row.get('audience') ?? {}) as { members?: string[] };
      return (
        (row.get('tripMember') as ParseObject).id !== member.id &&
        !(audience.members ?? []).includes(member.id!)
      );
    }
    return false;
  });
}

/** Deletes a member and everything that is theirs on the trip. */
export async function purgeMember(
  Parse: ParseSdk,
  deps: CloudDeps,
  trip: ParseObject,
  member: ParseObject,
) {
  const user = member.get('user') as ParseUser | undefined;
  const role = member.get('role') as TripMemberRole;
  // Every row, not only the first thousand: removal deletes all that is theirs.
  const by = (className: string, field: string) =>
    findAll(new Parse.Query(className).equalTo(field, member));
  const destroy = async (rows: ParseObject[]) => {
    if (rows.length) await Parse.Object.destroyAll(rows, master);
  };

  // Access first: out of the trip's role, so every role-based ACL closes at once.
  if (user) {
    const tripRoleRow = await tripRole(
      Parse,
      trip,
      isOrganizerRole(role) ? 'organizers' : 'members',
    );
    tripRoleRow.getUsers().remove(user);
    await tripRoleRow.save(null, master);
  }

  // Pods: their places (the waitlist moves up), and the pods they started.
  for (const row of await by('PodMember', 'tripMember')) await removeFromPod(Parse, deps, row);
  for (const pod of await by('Pod', 'createdBy')) {
    await destroy(await new Parse.Query('PodMember').equalTo('pod', pod).limit(1000).find(master));
    await pod.destroy(master);
  }
  for (const pod of await by('Pod', 'leader')) {
    pod.unset('leader');
    await pod.save(null, master);
  }

  await destroy(await by('ActionResponse', 'subject'));
  await destroy(await by('Choice', 'tripMember'));

  // Their photos and personal documents, with the files.
  const photos = await by('Photo', 'uploader');
  const documents = await by('Document', 'tripMember');
  await deleteStoredFiles(
    deps,
    [...photos, ...documents].flatMap((row) => storedFilesOf(row, 'file')),
  );
  await destroy([...photos, ...documents]);
  // Group documents they filed as an organizer stay with the group, filed by the owner.
  const filed = await by('Document', 'createdBy');
  if (filed.length) {
    const owner = await new Parse.Query('TripMember')
      .equalTo('trip', trip)
      .equalTo('role', 'owner')
      .first(master);
    if (owner && owner.id !== member.id) {
      for (const doc of filed) doc.set('createdBy', owner);
      await Parse.Object.saveAll(filed, master);
    } else await destroy(filed);
  }

  // Day of: their help requests and shared locations; others' that chose them.
  await destroy(await by('HelpRequest', 'tripMember'));
  await destroy(await by('LocationShare', 'tripMember'));
  for (const help of await by('HelpRequest', 'resolvedBy')) {
    help.unset('resolvedBy');
    await help.save(null, master);
  }
  const sharedWith = await new Parse.Query('LocationShare')
    .equalTo('trip', trip)
    .equalTo('audience.members', member.id)
    .limit(1000)
    .find(master);
  for (const share of sharedWith) {
    const audience = share.get('audience') as { members?: string[] };
    share.set('audience', {
      ...audience,
      members: (audience.members ?? []).filter((id) => id !== member.id),
    });
  }
  if (sharedWith.length) await Parse.Object.saveAll(sharedWith, master);

  // The day's companions (docs/plans/day-companions.md): their meal checks and
  // safety answers; what they claimed to bring goes back to the group; and, as
  // theirs, their postcards (whose links stop) and their passport stamps.
  await destroy(await by('MealCheck', 'tripMember'));
  await destroy(await by('SafetyAnswer', 'tripMember'));
  await destroy(await by('StepSkip', 'tripMember'));
  await destroy(await by('MoodAnswer', 'tripMember'));
  // The advent calendar's doors with their face (docs/plans/quiet-helpers.md, section 7).
  await destroy(await by('TripDoor', 'tripMember'));
  // The places they put on the group's map (docs/plans/shared-moments.md, section 3).
  await destroy(await by('MapPin', 'tripMember'));
  await destroy(await by('MealKeep', 'tripMember'));
  // Their badge, wristband and luggage tag stop working, and they leave the counts
  // (docs/plans/well-prepared.md, section 6).
  await destroy(await by('TripTag', 'tripMember'));
  await forgetInRollCalls(Parse, trip, member.id!);
  // Their lines in the trip book, their hearts and what they kept out of it.
  await destroy(await by('DayLine', 'tripMember'));
  await forgetInBook(Parse, trip, member.id!);
  // Their songs, and their hearts for others' (docs/plans/in-good-company.md, section 4).
  await forgetInSoundtrack(Parse, trip, member);
  // Their hearts on the wish cards leave the counts (docs/plans/playful-planning.md, section 5).
  await destroy(await by('Wish', 'tripMember'));
  // The links they gave to people at home stop, with the addresses left there and
  // the journeys they added (docs/plans/people-at-home.md, section 6).
  for (const className of ['HomeLink', 'HomeEmail', 'HomeJourney'])
    await destroy(await by(className, 'tripMember'));
  // Their receipts, with the pictures; those they decided for others stay as they are.
  const receipts = await by('Receipt', 'tripMember');
  await deleteStoredFiles(
    deps,
    receipts.flatMap((row) => storedFilesOf(row, 'file')),
  );
  await destroy(receipts);
  const decided = await by('Receipt', 'decidedBy');
  for (const receipt of decided) receipt.unset('decidedBy');
  if (decided.length) await Parse.Object.saveAll(decided, master);
  // What they put in the time capsule, sealed or not.
  await destroy(await by('CapsuleNote', 'tripMember'));
  const claimed = await by('PackingItem', 'claimedBy');
  for (const item of claimed) {
    item.unset('claimedBy');
    item.unset('claimedName');
  }
  if (claimed.length) await Parse.Object.saveAll(claimed, master);
  if (user) {
    for (const className of ['Postcard', 'PassportStamp'])
      await destroy(
        await findAll(new Parse.Query(className).equalTo('trip', trip).equalTo('user', user)),
      );
  }

  // Chat: what they wrote or said, their line to the organizers, their reactions.
  await purgeMemberChat(Parse, deps, trip, member);

  for (const other of await by('TripMember', 'buddy')) {
    other.unset('buddy');
    await other.save(null, master);
  }
  await destroy(await by('TripMemberPrivate', 'tripMember'));

  if (user) {
    const email = ((user.get('email') as string | undefined) ?? '').toLowerCase();
    const uploads = await findAll(
      new Parse.Query('Upload')
        .equalTo('trip', trip)
        .equalTo('uploader', user)
        .equalTo('status', 'pending'),
    );
    await deleteStoredFiles(
      deps,
      uploads.map((u) => u.get('file') as StoredFile),
    );
    await destroy(uploads);
    // Their invitation (so its link cannot bring them back) and their notifications.
    const invitations = await Parse.Query.or(
      new Parse.Query('Invitation').equalTo('trip', trip).equalTo('acceptedBy', user),
      new Parse.Query('Invitation').equalTo('trip', trip).equalTo('email', email),
    )
      .limit(1000)
      .find(master);
    await destroy(invitations);
    await destroy(
      await new Parse.Query('Notification')
        .equalTo('trip', trip)
        .equalTo('user', user)
        .limit(1000)
        .find(master),
    );
    // Anything still naming them by name.
    await scrubAcls(Parse, trip, user);
  }

  await member.destroy(master);
}

export function registerMembers(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('removeMember', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(memberInput, request.params);
    const access = await organizerAccess(Parse, input.tripId, user);
    const member = await memberOf(Parse, access.trip, input.memberId);
    if (member.id === access.member.id) throw invalid('Leave the trip instead.');
    if (member.get('role') === 'owner')
      throw forbidden('The owner cannot be removed. They can hand the trip over first.');
    await purgeMember(Parse, deps, access.trip, member);
    await audit(Parse, {
      trip: access.trip,
      actorType: 'user',
      actor: user.id,
      action: 'member.removed',
      target: member.id,
    });
    return { removed: true };
  });

  Parse.Cloud.define('leaveTrip', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(z.strictObject({ tripId: objectIdSchema }), request.params);
    const access = await tripAccess(Parse, tripId, user);
    if (access.role === 'owner')
      throw invalid('The owner cannot leave. Hand the trip over to someone first.');
    await purgeMember(Parse, deps, access.trip, access.member);
    await audit(Parse, {
      trip: access.trip,
      actorType: 'user',
      actor: user.id,
      action: 'member.left',
      target: access.member.id,
    });
    return { left: true };
  });

  Parse.Cloud.define('setMemberRole', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(memberInput.extend({ role: z.enum(invitableRoles) }), request.params);
    const access = await organizerAccess(Parse, input.tripId, user);
    const member = await memberOf(Parse, access.trip, input.memberId);
    const from = member.get('role') as TripMemberRole;
    if (from === 'owner')
      throw forbidden('The owner keeps their role until they hand the trip over.');
    if (from === input.role) return { role: from };
    const memberUser = member.get('user') as ParseUser | undefined;
    if (memberUser) {
      await moveToRole(Parse, access.trip, memberUser, from, input.role);
      if (isGuideRole(from) && !isGuideRole(input.role))
        await revokeGuideAccess(Parse, access.trip, member, memberUser);
    }
    member.set('role', input.role);
    await member.save(null, master);
    await audit(Parse, {
      trip: access.trip,
      actorType: 'user',
      actor: user.id,
      action: `member.role.${input.role}`,
      target: member.id,
    });
    return { role: input.role };
  });

  Parse.Cloud.define('transferOwnership', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(memberInput, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    if (access.role !== 'owner') throw forbidden('Only the owner can hand the trip over.');
    const member = await memberOf(Parse, access.trip, input.memberId);
    const memberUser = member.get('user') as ParseUser | undefined;
    if (member.id === access.member.id || !memberUser)
      throw invalid('Choose another member with an account.');
    await moveToRole(Parse, access.trip, memberUser, member.get('role') as TripMemberRole, 'owner');
    member.set('role', 'owner');
    access.member.set('role', 'co_organizer');
    await Parse.Object.saveAll([member, access.member], master);
    access.trip.set('owner', memberUser);
    await access.trip.save(null, master);
    await audit(Parse, {
      trip: access.trip,
      actorType: 'user',
      actor: user.id,
      action: 'trip.owner_changed',
      target: member.id,
    });
    return { ownerId: member.id };
  });
}
