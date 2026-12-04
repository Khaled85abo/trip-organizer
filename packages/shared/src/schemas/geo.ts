import { z } from 'zod';

/** A WGS 84 position. Stored on activity locations and trip destinations. */
export const geoPointSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type GeoPoint = z.infer<typeof geoPointSchema>;

/**
 * What kind of place a trip goes to. Chosen by the organizer or derived from
 * geocoding; theme suggestions use it (docs/05-design-system.md#theme-suggestions).
 */
export const destinationKinds = ['coast', 'mountain', 'countryside', 'city', 'warm'] as const;
export type DestinationKind = (typeof destinationKinds)[number];

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres. */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}
