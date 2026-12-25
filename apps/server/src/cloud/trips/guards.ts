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
  funFacts: z.record(z.string(), z.string().max(280)).optional(),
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
    parseInput(
      tripFieldsSchema,
      Object.fromEntries(
        dirty.filter((k) => k in tripFieldsSchema.shape).map((k) => [k, trip.get(k)]),
      ),
    );
    const start = trip.get('startDate') as Date;
    const end = trip.get('endDate') as Date;
    if (start && end && end < start) throw invalid('endDate: The trip cannot end before it starts');
  });

  Parse.Cloud.beforeSave('TripMember', (request) => {
    syncFileInfo(request.object, 'TripMember');
    if (request.master) return;
    if (!request.original) throw forbidden('Join trips through an invitation.');
    const member = request.object;
    const dirty = member.dirtyKeys();
    assertOnlyKeys(dirty, memberEditableTripMemberFields, 'Membership');
    parseInput(tripMemberFieldsSchema, Object.fromEntries(dirty.map((k) => [k, member.get(k)])));
  });
}
