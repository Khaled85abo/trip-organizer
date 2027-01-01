import {
  enabledTravelWays,
  legMeters,
  legModeFor,
  transportConfigSchema,
  tripFootprintInputSchema,
  wayTotal,
  type TranslatableText,
  type TravelChoice,
  type TravelWay,
  type TripFootprint,
  type TripFootprintLeg,
} from '@trip-organizer/shared';
import {
  findAll,
  mapLimit,
  master,
  organizerAccess,
  requireUser,
  stepAudience,
  travellingMembers,
  type ParseObject,
} from '../context';
import { drawnRoute } from '../dayOf/routes';
import { parseInput } from '../errors';
import type { ParseSdk } from '../types';

/**
 * `tripFootprint` (docs/plans/well-prepared.md, section 2): how many people go
 * each way on each leg, and the estimate for them. Organizers only; it holds
 * numbers, no names. The distance is the way the map has drawn already.
 */
export function registerFootprint(Parse: ParseSdk) {
  async function legOf(trip: ParseObject, activity: ParseObject): Promise<TripFootprintLeg | null> {
    const parsed = transportConfigSchema.safeParse(activity.get('config'));
    if (!parsed.success) return null;
    const config = parsed.data;
    const ways = enabledTravelWays(config);
    const [members, choices, route] = await Promise.all([
      stepAudience(Parse, trip, activity, 'attending'),
      findAll(new Parse.Query('Choice').equalTo('activity', activity)),
      config.from?.geo && config.to?.geo
        ? drawnRoute(Parse, legModeFor(config.mode), config.from.geo, config.to.geo)
        : null,
    ]);
    const choiceOf = new Map(
      choices.map((c) => [
        (c.get('tripMember') as ParseObject).id!,
        c.get('value') as Partial<TravelChoice> | undefined,
      ]),
    );
    // Who has not chosen is counted with what they get if they do not.
    const fallback = config.travel.defaultWay ?? ways[0] ?? 'group';
    const count = new Map<TravelWay, number>();
    let cars = 0;
    let undecided = 0;
    for (const member of members) {
      const choice = choiceOf.get(member.id!);
      const chosen = choice?.way && ways.includes(choice.way) ? choice.way : null;
      if (!chosen && ways.length > 1) undecided += 1;
      if (chosen === 'rideshare' && choice?.drive) cars += 1;
      const way = chosen ?? fallback;
      count.set(way, (count.get(way) ?? 0) + 1);
    }
    return {
      activityId: activity.id!,
      title: activity.get('title') as TranslatableText,
      startAt: (activity.get('startAt') as Date).toISOString(),
      from: config.from?.name ?? null,
      to: config.to?.name ?? null,
      meters:
        config.from?.geo && config.to?.geo
          ? Math.round(legMeters(config.mode, config.from.geo, config.to.geo, route))
          : null,
      ways: ways
        .map((way) => wayTotal(config, way, count.get(way) ?? 0, cars, route))
        .filter((w) => w.people > 0),
      undecided,
    };
  }

  Parse.Cloud.define('tripFootprint', async (request): Promise<TripFootprint> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripFootprintInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const [activities, people] = await Promise.all([
      new Parse.Query('Activity')
        .equalTo('trip', trip)
        .equalTo('type', 'transport')
        .notEqualTo('status', 'cancelled')
        .ascending('startAt')
        .limit(200)
        .find(master),
      travellingMembers(Parse, trip),
    ]);
    const legs = await mapLimit(activities, 5, (activity) => legOf(trip, activity));
    return { people: people.length, legs: legs.filter((leg) => leg !== null) };
  });
}
