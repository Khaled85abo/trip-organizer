import { isOrganizerRole, tripRoleName, type TripMemberRole } from '@trip-organizer/shared';
import type { ParseSdk } from '../types';

type ParseObject = InstanceType<ParseSdk['Object']>;
type ParseUser = InstanceType<ParseSdk['User']>;
type ParseRole = InstanceType<ParseSdk['Role']>;

const master = { useMasterKey: true } as const;

/**
 * Creates the trip's two roles. The organizers role is a child of the members
 * role, so organizers inherit everything members can read
 * (docs/07-data-model.md#design-rules, rule 3). Role objects are master-only.
 */
export async function createTripRoles(Parse: ParseSdk, trip: ParseObject) {
  if (!trip.id) throw new Error('Save the trip before creating its roles');
  const organizers = new Parse.Role(tripRoleName(trip.id, 'organizers'), new Parse.ACL());
  await organizers.save(null, master);
  const members = new Parse.Role(tripRoleName(trip.id, 'members'), new Parse.ACL());
  members.getRoles().add(organizers);
  await members.save(null, master);
  return { organizers, members };
}

export interface AddMemberInput {
  trip: ParseObject;
  user: ParseUser;
  role: TripMemberRole;
  rsvp?: 'pending' | 'yes' | 'no' | 'maybe';
}

/**
 * Adds a user to a trip: role membership, a `TripMember` row other members
 * can see, and a `TripMemberPrivate` row only the member and organizers can
 * read. Idempotent: an existing membership is returned unchanged.
 *
 * Server-side only: `acceptInvitation` and `approveInvitation` are the public entry points.
 */
export async function addTripMember(Parse: ParseSdk, input: AddMemberInput) {
  const trip = await input.trip.fetch(master);
  const organizersRole = trip.get('organizersRole') as ParseRole | undefined;
  const membersRole = trip.get('membersRole') as ParseRole | undefined;
  if (!organizersRole || !membersRole || !trip.id) throw new Error('Trip has no roles');
  // ACLs name roles; the names follow from the trip id.
  const organizers = tripRoleName(trip.id, 'organizers');
  const members = tripRoleName(trip.id, 'members');

  const existing = await new Parse.Query('TripMember')
    .equalTo('trip', trip)
    .equalTo('user', input.user)
    .first(master);
  if (existing) return existing;

  const roleToJoin = isOrganizerRole(input.role) ? organizersRole : membersRole;
  const role = await roleToJoin.fetch(master);
  role.getUsers().add(input.user);
  await role.save(null, master);

  const user = await input.user.fetch(master);

  // A stable number per trip, so partner views can say "Guest 12" without a name.
  // `increment` is atomic in the database, and the save returns the new value.
  trip.increment('guestCounter');
  await trip.save(null, master);
  const guestNumber = trip.get('guestCounter') as number;

  const member = new Parse.Object('TripMember');
  member.set({
    trip,
    user,
    role: input.role,
    displayName: user.get('displayName') ?? '',
    rsvp: input.rsvp ?? 'pending',
    badges: [],
    guestNumber,
  });
  const memberAcl = new Parse.ACL();
  memberAcl.setRoleReadAccess(members, true);
  memberAcl.setRoleWriteAccess(organizers, true);
  // The member may edit a few of their own fields; beforeSave limits which.
  memberAcl.setWriteAccess(user, true);
  member.setACL(memberAcl);
  await member.save(null, master);

  const privateRow = new Parse.Object('TripMemberPrivate');
  privateRow.set({ tripMember: member, trip, contactShared: false });
  const privateAcl = new Parse.ACL();
  privateAcl.setReadAccess(user, true);
  privateAcl.setRoleReadAccess(organizers, true);
  privateRow.setACL(privateAcl);
  await privateRow.save(null, master);

  return member;
}
