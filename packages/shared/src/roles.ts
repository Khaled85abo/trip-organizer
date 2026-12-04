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
