/**
 * Per-trip Parse role names (docs/07-data-model.md#design-rules). The
 * organizers role is a child of the members role, so organizers inherit
 * member read access.
 */
export type TripRoleKind = 'organizers' | 'members';

export function tripRoleName(tripId: string, kind: TripRoleKind): string {
  if (!/^[A-Za-z0-9]+$/.test(tripId)) throw new Error('Invalid trip id');
  return `trip_${tripId}_${kind}`;
}

export function groupHelpersRoleName(tripId: string, groupId: string): string {
  if (!/^[A-Za-z0-9]+$/.test(tripId) || !/^[A-Za-z0-9]+$/.test(groupId)) {
    throw new Error('Invalid id');
  }
  return `trip_${tripId}_group_${groupId}_helpers`;
}

export const tripMemberRoles = ['owner', 'co_organizer', 'helper', 'member'] as const;
export type TripMemberRole = (typeof tripMemberRoles)[number];

export function isOrganizerRole(role: TripMemberRole): boolean {
  return role === 'owner' || role === 'co_organizer';
}

/**
 * Who may start a new trip, given the roles they hold across their trips:
 * anyone who organizes a trip, and a new account that has no trips yet (so a
 * group organizer can start their first one). People who only take part in
 * trips as members or guides cannot start their own.
 */
export function canStartTrips(roles: readonly TripMemberRole[]): boolean {
  return roles.length === 0 || roles.some(isOrganizerRole);
}

/**
 * Who members can turn to for help on the trip: the organizers and the group
 * guides (the `helper` role). They receive help requests and see the location
 * a member shares with them.
 */
export const guideRoles = ['owner', 'co_organizer', 'helper'] as const satisfies TripMemberRole[];

export function isGuideRole(role: TripMemberRole): boolean {
  return (guideRoles as readonly string[]).includes(role);
}
