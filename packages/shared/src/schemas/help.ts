import { z } from 'zod';
import { objectIdSchema } from './ids';

/**
 * Help from the group's guides (docs/04-features.md#help-and-location-sharing).
 * A member who is lost shares where they are; a member booking their own
 * ticket asks for a hand. Requests go to the organizers and the group guides,
 * and nobody else. A shared location lives only as long as the member keeps
 * sharing it.
 */
export const helpKinds = ['lost', 'ticket', 'other'] as const;
export type HelpKind = (typeof helpKinds)[number];

export const helpStatuses = ['open', 'resolved'] as const;
export type HelpStatus = (typeof helpStatuses)[number];

/** How long a member can share a live location in one go, in minutes. */
export const shareDurations = [15, 30, 60, 120] as const;
export type ShareDuration = (typeof shareDurations)[number];

export const sharedLocationSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** The device's estimate, in metres. */
  accuracy: z.number().nonnegative().max(100_000).optional(),
});
export type SharedLocation = z.infer<typeof sharedLocationSchema>;

const phone = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[+0-9 ()\-./]*$/, 'Use digits, spaces and + ( ) - only');

export const askForHelpInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    kind: z.enum(helpKinds),
    /** The activity it is about: the leg whose ticket the member books. */
    activityId: objectIdSchema.optional(),
    message: z.string().trim().max(500).optional(),
    /** Where the guide can call the member back. */
    phone: phone.optional(),
    location: sharedLocationSchema.optional(),
    /** Keep sharing the location for this long. Needs a location. */
    shareMinutes: z
      .union(shareDurations.map((d) => z.literal(d)) as [z.ZodLiteral<ShareDuration>])
      .optional(),
  })
  .refine((v) => !v.shareMinutes || v.location, {
    message: 'Sharing needs a location',
    path: ['location'],
  })
  .refine((v) => v.kind !== 'lost' || v.location || v.message, {
    message: 'Share where you are, or say where you think you are',
    path: ['location'],
  });
export type AskForHelpInput = z.input<typeof askForHelpInputSchema>;

export const updateHelpLocationInputSchema = z.strictObject({
  requestId: objectIdSchema,
  location: sharedLocationSchema,
});

export const helpRequestIdInputSchema = z.strictObject({ requestId: objectIdSchema });

/** Minimum seconds between two location updates from one member. */
export const LOCATION_UPDATE_SECONDS = 15;
