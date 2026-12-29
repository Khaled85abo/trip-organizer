import type { GeoPoint } from '@trip-organizer/shared';

/**
 * Find the group (docs/plans/day-companions.md, section 4): the maths behind
 * the compass. Only the phone's position and compass are used, so it works
 * without a map or a connection. Pure and tested.
 */

/** Within this distance the member has arrived. */
export const ARRIVED_METERS = 20;

const rad = Math.PI / 180;

/** The initial great-circle bearing from one place to another, in degrees clockwise from north. */
export function bearingDeg(from: GeoPoint, to: GeoPoint): number {
  const φ1 = from.lat * rad;
  const φ2 = to.lat * rad;
  const Δλ = (to.lng - from.lng) * rad;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) / rad + 360) % 360;
}

/** Where the arrow points on screen: the bearing seen from the way the phone faces, in (−180, 180]. */
export function relativeAngle(bearing: number, heading: number): number {
  const d = (((bearing - heading) % 360) + 360) % 360;
  return d > 180 ? d - 360 : d;
}

/**
 * The way the phone's top faces, in degrees from north, from an orientation
 * event: Safari gives `webkitCompassHeading` directly; elsewhere an absolute
 * event's `alpha` turns the other way. The screen's own rotation is added.
 * Null when the event does not know north.
 */
export function headingFrom(
  event: { webkitCompassHeading?: number | null; alpha: number | null; absolute?: boolean },
  screenAngle = 0,
): number | null {
  let heading: number | null = null;
  if (typeof event.webkitCompassHeading === 'number' && !Number.isNaN(event.webkitCompassHeading))
    heading = event.webkitCompassHeading;
  else if (event.absolute && typeof event.alpha === 'number') heading = 360 - event.alpha;
  if (heading === null) return null;
  return (((heading + screenAngle) % 360) + 360) % 360;
}

/**
 * Eases the heading towards a new reading the short way round, so the arrow
 * does not spin through 360° when north is crossed and does not shiver.
 */
export function smoothHeading(previous: number | null, next: number, factor = 0.25): number {
  if (previous === null) return next;
  const delta = relativeAngle(next, previous);
  return (((previous + delta * factor) % 360) + 360) % 360;
}

/** The distance to show: metres rounded to 5 under a kilometre, else kilometres to one decimal. */
export function displayDistance(meters: number): { value: number; unit: 'meter' | 'kilometer' } {
  if (meters < 1000) return { value: Math.max(0, Math.round(meters / 5) * 5), unit: 'meter' };
  return { value: Math.round(meters / 100) / 10, unit: 'kilometer' };
}
