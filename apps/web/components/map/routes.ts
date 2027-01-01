import {
  curveBetween,
  legModeFor,
  transportConfigSchema,
  type GeoPoint,
  type LegMode,
  type RoutedLeg,
} from '@trip-organizer/shared';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { cloud } from '@/lib/parse/cloud';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { MapLine } from './TripMap';

/** The way between a day's stops: what the Map screen and the trip book draw. */

/** Where an activity is on the map: its place, or for a transfer where it leaves from. */
export function geoOf(activity: TimelineActivity): GeoPoint | null {
  if (activity.location?.geo) return activity.location.geo;
  if (activity.type === 'transport') {
    const c = transportConfigSchema.safeParse(activity.config);
    return c.success ? (c.data.from?.geo ?? c.data.to?.geo ?? null) : null;
  }
  return null;
}

/** A transfer's line, from where it leaves to where it arrives, when both are on the map. */
export function transferOf(activity: TimelineActivity): GeoPoint[] | null {
  if (activity.type !== 'transport') return null;
  const c = transportConfigSchema.safeParse(activity.config);
  const from = c.success ? (c.data.from?.geo ?? activity.location?.geo) : undefined;
  const to = c.success ? c.data.to?.geo : undefined;
  return from && to ? [from, to] : null;
}

export interface Leg {
  id: string;
  from: GeoPoint;
  to: GeoPoint;
  by: LegMode;
  kind: MapLine['kind'];
}

/**
 * The legs of a day, in order: from where one stop ends to where the next
 * begins on foot, and within a transfer from where it leaves to where it
 * arrives, by its mode.
 */
export function legsOf(activities: TimelineActivity[]): Leg[] {
  const legs: Leg[] = [];
  let previous: { id: string; end: GeoPoint } | null = null;
  for (const activity of activities) {
    const at = geoOf(activity);
    if (!at) continue;
    const transfer = transferOf(activity);
    const begin = transfer?.[0] ?? at;
    if (previous)
      legs.push({
        id: `walk-${previous.id}-${activity.id}`,
        from: previous.end,
        to: begin,
        by: 'walk',
        kind: 'route',
      });
    if (transfer) {
      const mode = transportConfigSchema.safeParse(activity.config);
      legs.push({
        id: `transfer-${activity.id}`,
        from: transfer[0]!,
        to: transfer[1]!,
        by: mode.success ? legModeFor(mode.data.mode) : 'walk',
        kind: 'transfer',
      });
    }
    previous = { id: activity.id, end: transfer?.[1] ?? at };
  }
  return legs;
}

const legKey = (legs: Leg[]) =>
  legs
    .map(
      (l) =>
        `${l.by}:${l.from.lat.toFixed(5)},${l.from.lng.toFixed(5)}>${l.to.lat.toFixed(5)},${l.to.lng.toFixed(5)}`,
    )
    .join('|');

/** The ways between stops as people travel them, from the server. */
export const routesQuery = (tripId: string, legs: Leg[], sessionToken: string) => ({
  queryKey: ['trip', tripId, 'routes', legKey(legs)],
  enabled: legs.length > 0,
  staleTime: Infinity,
  // The route lines stay on the map offline (lib/offline/keep.ts).
  gcTime: KEPT_GC_TIME,
  retry: 1,
  queryFn: () =>
    cloud<{ legs: RoutedLeg[] }>(
      'tripRoutes',
      { tripId, legs: legs.map(({ from, to, by }) => ({ from, to, by })) },
      sessionToken,
    ),
});

/** The lines to draw; a leg without a known way is a gentle curve. */
export const linesOf = (legs: Leg[], routed: RoutedLeg[] | undefined): MapLine[] =>
  legs.map((leg, i) => {
    const points = routed?.[i]?.points ?? curveBetween(leg.from, leg.to);
    return { id: leg.id, kind: leg.kind, points: points.map(([lng, lat]) => ({ lat, lng })) };
  });
