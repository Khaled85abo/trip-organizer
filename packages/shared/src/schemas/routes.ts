import { z } from 'zod';
import { geoPointSchema } from './geo';
import { objectIdSchema } from './ids';

/**
 * How the trip map draws the way between stops (docs/04-features.md#trip-map-p3):
 * along streets for a walk or a drive, along the ferry lines for a boat, and
 * as a gentle curve for a train or a flight, which no router here follows.
 */
export const legModes = ['walk', 'drive', 'water', 'rail', 'air'] as const;
export type LegMode = (typeof legModes)[number];

export const MAX_ROUTE_LEGS = 30;

export const tripRoutesInputSchema = z.strictObject({
  tripId: objectIdSchema,
  legs: z
    .array(z.strictObject({ from: geoPointSchema, to: geoPointSchema, by: z.enum(legModes) }))
    .min(1)
    .max(MAX_ROUTE_LEGS),
});
export type TripRoutesInput = z.infer<typeof tripRoutesInputSchema>;

/** A leg as drawn: `[lng, lat]` pairs, or null when it could not be routed (draw a curve). */
export interface RoutedLeg {
  by: LegMode;
  points: [number, number][] | null;
}

/** The transport mode of a leg, as the router understands it. */
export function legModeFor(transportMode: string): LegMode {
  switch (transportMode) {
    case 'bus':
    case 'coach':
    case 'car':
    case 'taxi':
      return 'drive';
    case 'ferry':
    case 'boat':
      return 'water';
    case 'train':
    case 'tram':
    case 'metro':
      return 'rail';
    case 'flight':
    case 'cableCar':
      return 'air';
    default:
      return 'walk';
  }
}

/**
 * A gentle curve between two points, for legs no router follows: a quadratic
 * Bézier bowed to one side by a tenth of the distance. Not a ruler line.
 */
export function curveBetween(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
  steps = 24,
): [number, number][] {
  const mid = { lng: (from.lng + to.lng) / 2, lat: (from.lat + to.lat) / 2 };
  const dx = to.lng - from.lng;
  const dy = to.lat - from.lat;
  const control = { lng: mid.lng - dy * 0.2, lat: mid.lat + dx * 0.2 };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const a = (1 - t) ** 2;
    const b = 2 * (1 - t) * t;
    const c = t ** 2;
    return [
      a * from.lng + b * control.lng + c * to.lng,
      a * from.lat + b * control.lat + c * to.lat,
    ];
  });
}
