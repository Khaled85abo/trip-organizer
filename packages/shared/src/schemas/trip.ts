import { z } from 'zod';
import { tripThemeIds } from '../themes/registry';
import { modePreferenceSchema, timeZoneSchema, translatableTextSchema } from './common';
import { destinationKinds, geoPointSchema } from './geo';
import { groupSupportSchema } from './facilities';
import { doorCounts } from './quietHelpers';

export const tripStatuses = ['draft', 'planning', 'live', 'wrapped', 'archived'] as const;
export type TripStatus = (typeof tripStatuses)[number];

/**
 * Days after a trip's last day before it is archived
 * (docs/04-features.md#archive-and-memories). An archived trip is never
 * deleted: it stays for its members to revisit, photos and videos included.
 */
export const ARCHIVE_AFTER_DAYS = 14;

/** Archive a trip now, or reopen an archived one. */
export const setTripArchivedInputSchema = z.strictObject({
  tripId: z.string().regex(/^[A-Za-z0-9]{1,32}$/),
  archived: z.boolean(),
});

/** Whether a trip's last day is behind it (the day after `endDate`, a UTC instant of its last day). */
export function tripIsOver(trip: { endDate: string | Date }, now: Date = new Date()): boolean {
  return new Date(trip.endDate).getTime() + 24 * 3600_000 <= now.getTime();
}

export const tripThemeSchema = z.object({
  id: z.enum(tripThemeIds),
  accent: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  mode: modePreferenceSchema.default('auto'),
});
export type TripTheme = z.infer<typeof tripThemeSchema>;

/**
 * Where the trip goes. `kind` and `geo` feed theme suggestions, weather and
 * the trip map (Phase 3); both are optional, so a typed name alone still works.
 */
export const tripDestinationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(destinationKinds).optional(),
  geo: geoPointSchema.optional(),
});
export type TripDestination = z.infer<typeof tripDestinationSchema>;

/**
 * Input of the `createTrip` Cloud function. Dates are calendar dates in the
 * trip's own time zone; the server stores them as UTC instants.
 */
export const createTripInputSchema = z
  .object({
    title: translatableTextSchema,
    startDate: z.iso.date(),
    endDate: z.iso.date(),
    timeZone: timeZoneSchema,
    theme: tripThemeSchema,
    emoji: z.string().max(16).optional(),
    destination: tripDestinationSchema.optional(),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: 'The trip cannot end before it starts',
    path: ['endDate'],
  });
export type CreateTripInput = z.infer<typeof createTripInputSchema>;

/**
 * Fields a member may change on their own `TripMember` row over REST. Fun facts
 * go through `saveMyCard`, which knows the prompts and their length; over REST
 * any number of answers fitted, megabytes per member, sent to everyone on the
 * trip (docs/plans/security-review-2.md, S30).
 */
export const memberEditableTripMemberFields = ['rsvp', 'lastSeenAt'] as const;
export const rsvpValues = ['pending', 'yes', 'no', 'maybe'] as const;

const phoneSchema = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[+0-9 ()\-./]*$/, 'Use digits, spaces and + ( ) - only');

/** A contact members can reach during the trip, shown on the emergency card. */
export const tripContactSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  phone: phoneSchema,
  role: z.string().trim().max(60).optional(),
});
export type TripContact = z.infer<typeof tripContactSchema>;

export const tripSettingsSchema = z.strictObject({
  gamification: z.boolean().default(false),
  memberPods: z.boolean().default(true),
  /** The trip passport (docs/plans/day-companions.md, D12): on unless a formal trip turns it off. */
  passport: z.boolean().default(true),
  /** Painted postcards to people at home: on unless the organizer (a teacher) turns them off. */
  postcards: z.boolean().default(true),
  /** People at home (docs/plans/people-at-home.md, D9): members share their journeys with others. */
  atHome: z.boolean().default(true),
  /** Our map (docs/plans/shared-moments.md, section 3): members put places on the trip's map. */
  ourMap: z.boolean().default(true),
  /** The name game on who's who (docs/plans/quiet-helpers.md, section 4). */
  nameGame: z.boolean().default(true),
  /** The advent calendar: how many of the last days before departure have a door; 0 is off (D9). */
  doors: z.union([z.literal(0), ...doorCounts.map((n) => z.literal(n))]).default(0),
  /** Days after the trip ends before health snapshots are purged (Q9: default 30, 0–90). */
  retentionDays: z.number().int().min(0).max(90).default(30),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default('SEK'),
  contacts: z.array(tripContactSchema).max(5).default([]),
  emergency: z
    .strictObject({
      number: z.string().trim().min(2).max(16).default('112'),
      hospital: z
        .strictObject({
          name: z.string().trim().min(1).max(120),
          address: z.string().trim().max(200).optional(),
          phone: phoneSchema.optional(),
        })
        .optional(),
      note: z.string().trim().max(300).optional(),
    })
    .default({ number: '112' }),
  /** What the group always has with it: a first-aid kit, a defibrillator, a trained guide, … */
  groupSupport: groupSupportSchema.default([]),
});
export type TripSettings = z.infer<typeof tripSettingsSchema>;
export const defaultTripSettings: TripSettings = tripSettingsSchema.parse({});

/** Input of `updateTrip`: any subset of what the wizard sets, in the same formats. */
export const updateTripInputSchema = z
  .strictObject({
    tripId: z.string().regex(/^[A-Za-z0-9]{1,32}$/),
    title: translatableTextSchema.optional(),
    description: translatableTextSchema.nullable().optional(),
    startDate: z.iso.date().optional(),
    endDate: z.iso.date().optional(),
    timeZone: timeZoneSchema.optional(),
    destination: tripDestinationSchema.nullable().optional(),
    theme: tripThemeSchema.optional(),
    emoji: z.string().max(16).nullable().optional(),
    settings: tripSettingsSchema.optional(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: 'The trip cannot end before it starts',
    path: ['endDate'],
  });
export type UpdateTripInput = z.input<typeof updateTripInputSchema>;
