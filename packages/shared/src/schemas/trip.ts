import { z } from 'zod';
import { tripThemeIds } from '../themes/registry';
import { modePreferenceSchema, timeZoneSchema, translatableTextSchema } from './common';
import { destinationKinds, geoPointSchema } from './geo';

export const tripStatuses = ['draft', 'planning', 'live', 'wrapped', 'archived'] as const;
export type TripStatus = (typeof tripStatuses)[number];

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

/** Fields a member may change on their own `TripMember` row. */
export const memberEditableTripMemberFields = ['rsvp', 'funFacts', 'lastSeenAt'] as const;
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
