import { z } from 'zod';
import {
  memberEditableTripMemberFields,
  rsvpValues,
  timeZoneSchema,
  translatableTextSchema,
  tripDestinationSchema,
  tripSettingsSchema,
  tripThemeSchema,
} from '@trip-organizer/shared';
import { assertOnlyKeys, forbidden, invalid, parseInput } from '../errors';
import { syncFileInfo } from '../files/files';
import type { ParseSdk } from '../types';

/** What organizers may change on a trip directly. Ownership, roles and status go through Cloud functions. */
export const organizerEditableTripFields = [
  'title',
  'description',
  'startDate',
  'endDate',
  'timeZone',
  'destination',
  'theme',
  'emoji',
  'settings',
] as const;

const tripFieldsSchema = z.object({
  title: translatableTextSchema.optional(),
  description: translatableTextSchema.optional(),
  timeZone: timeZoneSchema.optional(),
  theme: tripThemeSchema.optional(),
  emoji: z.string().max(16).optional(),
  settings: tripSettingsSchema.optional(),
  destination: tripDestinationSchema.optional(),
});

const tripMemberFieldsSchema = z.object({
  rsvp: z.enum(rsvpValues).optional(),
  lastSeenAt: z.date().optional(),
});

/**
 * Field-level guards. ACLs say *who* may write an object; these say *which
 * fields* (docs/02-roles-and-permissions.md#how-it-is-enforced).
 */
export function registerTripGuards(Parse: ParseSdk) {
  Parse.Cloud.beforeSave('Trip', (request) => {
    syncFileInfo(request.object, 'Trip');
    if (request.master) return;
    if (!request.original) throw forbidden('Create trips through createTrip.');
    // An archived trip is a keepsake: its plan changes only once an organizer
    // reopens it (setTripArchived), as everywhere else (docs/plans/security-review.md, S20).
    if (request.original.get('status') === 'archived') throw invalid('TRIP_ARCHIVED');
    const trip = request.object;
    const dirty = trip.dirtyKeys();
    assertOnlyKeys(dirty, organizerEditableTripFields, 'Trip');
    const parsed = parseInput(
      tripFieldsSchema,
      Object.fromEntries(
        dirty.filter((k) => k in tripFieldsSchema.shape).map((k) => [k, trip.get(k)]),
      ),
    );
    // Keep what was checked, not what was sent: extra keys inside the title,
    // description or theme used to be stored (security-review-2.md, S46).
    for (const [key, value] of Object.entries(parsed))
      if (value !== undefined) trip.set(key, value);
    const start = trip.get('startDate') as Date;
    const end = trip.get('endDate') as Date;
    if (start && end && end < start) throw invalid('endDate: The trip cannot end before it starts');
  });

  Parse.Cloud.beforeSave('TripMember', (request) => {
    syncFileInfo(request.object, 'TripMember');
    if (request.master) return;
    if (!request.original) throw forbidden('Join trips through an invitation.');
    // Organizers may write every row (its ACL), but their changes go through
    // Cloud functions: over REST, a row is its own member's alone (S30).
    const owner = (request.original.get('user') as { id?: string } | undefined)?.id;
    if (!owner || owner !== request.user?.id) throw forbidden('Only the member can change this.');
    const member = request.object;
    const dirty = member.dirtyKeys();
    assertOnlyKeys(dirty, memberEditableTripMemberFields, 'Membership');
    parseInput(tripMemberFieldsSchema, Object.fromEntries(dirty.map((k) => [k, member.get(k)])));
  });
}
