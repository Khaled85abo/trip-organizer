import { z } from 'zod';
import { sharedLocationSchema } from './help';
import { objectIdSchema } from './ids';

/**
 * Sharing a location (docs/04-features.md#sharing-a-location): a member shows
 * where they are to the trip's guides, to everyone on the trip, or to the
 * members they choose, for a while. Not only when lost: to find each other in
 * a crowd, at a market, on a hike. Only the latest position is kept, and only
 * while sharing lasts; stopping deletes it.
 */
export const locationShareMinutes = [30, 60, 180, 480] as const;
export type LocationShareMinutes = (typeof locationShareMinutes)[number];

export const locationAudienceSchema = z
  .strictObject({
    /** The organizers and group guides. */
    guides: z.boolean().default(true),
    /** Everyone on the trip. */
    everyone: z.boolean().default(false),
    /** Chosen members (their `TripMember` ids). */
    members: z.array(objectIdSchema).max(200).default([]),
  })
  .refine((a) => a.guides || a.everyone || a.members.length > 0, {
    message: 'Choose who sees your location',
    path: ['guides'],
  });
export type LocationAudience = z.infer<typeof locationAudienceSchema>;

export const shareLocationInputSchema = z.strictObject({
  tripId: objectIdSchema,
  audience: locationAudienceSchema,
  minutes: z.union(
    locationShareMinutes.map((m) => z.literal(m)) as [z.ZodLiteral<LocationShareMinutes>],
  ),
  location: sharedLocationSchema,
});
export type ShareLocationInput = z.input<typeof shareLocationInputSchema>;

export const updateLocationShareInputSchema = z.strictObject({
  shareId: objectIdSchema,
  location: sharedLocationSchema,
});

export const locationShareIdInputSchema = z.strictObject({ shareId: objectIdSchema });
