import {
  earlierInputSchema,
  mealConfigSchema,
  plainName,
  type EarlierMenu,
  type EarlierPartner,
  type Language,
  type PartnerType,
  type TranslatableText,
} from '@trip-organizer/shared';
import { findAll, master, organizerAccess, requireUser, type ParseObject } from '../context';
import { parseInput } from '../errors';
import type { ParseSdk } from '../types';
import { earlierTrips } from './trips';

/** One answer holds every dish of these menus. */
const MAX_MENUS = 20;

const keyOf = (name: string, type: string) => `${type}:${plainName(name)}`;
const pointerId = (object: ParseObject, field: string) =>
  (object.get(field) as ParseObject | undefined)?.id;

/**
 * Partners and menus of the trips one organized before (docs/plans/close-at-hand.md,
 * section 6). Worked out when asked, from those trips themselves: there is no
 * second list to keep, and a partner deleted there is forgotten here.
 */
export function registerEarlierPartners(Parse: ParseSdk) {
  Parse.Cloud.define('partnersFromBefore', async (request): Promise<EarlierPartner[]> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(earlierInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const trips = await earlierTrips(Parse, user, trip);
    if (!trips.length) return [];
    const [here, partners, links] = await Promise.all([
      new Parse.Query('Partner').equalTo('trip', trip).limit(1000).find(master),
      findAll(new Parse.Query('Partner').containedIn('trip', trips)),
      findAll(new Parse.Query('PartnerLink').containedIn('trip', trips)),
    ]);
    const stepsOf = new Map<string, Set<string>>();
    for (const link of links) {
      const id = pointerId(link, 'partner')!;
      const steps = stepsOf.get(id) ?? new Set();
      for (const step of link.get('activities') as string[]) steps.add(step);
      stepsOf.set(id, steps);
    }
    const ids = [...new Set([...stepsOf.values()].flatMap((s) => [...s]))];
    const steps = new Map(
      (
        await findAll(
          new Parse.Query('Activity')
            .containedIn('objectId', ids)
            .notEqualTo('status', 'cancelled')
            .select('title', 'startAt'),
        )
      ).map((step) => [step.id!, step]),
    );
    const startOf = new Map(trips.map((t) => [t.id!, t.get('startDate') as Date]));

    const known = new Set(here.map((p) => keyOf(p.get('name') as string, p.get('type') as string)));
    const groups = new Map<string, { row: EarlierPartner; trips: Set<string> }>();
    for (const partner of partners) {
      const name = partner.get('name') as string;
      const key = keyOf(name, partner.get('type') as string);
      if (known.has(key)) continue;
      const inTrip = pointerId(partner, 'trip')!;
      const last = [...(stepsOf.get(partner.id!) ?? [])]
        .flatMap((id) => steps.get(id) ?? [])
        .sort((a, b) => +(b.get('startAt') as Date) - +(a.get('startAt') as Date))[0];
      const row: EarlierPartner = {
        partnerId: partner.id!,
        name,
        type: partner.get('type') as PartnerType,
        contact: (partner.get('contact') as EarlierPartner['contact']) ?? {},
        locale: ((partner.get('locale') as string | undefined) ?? 'sv') as Language,
        trips: 1,
        lastAt: ((last?.get('startAt') as Date | undefined) ?? startOf.get(inTrip)!).toISOString(),
        lastFor: (last?.get('title') as TranslatableText | undefined) ?? null,
      };
      const group = groups.get(key);
      if (!group) {
        groups.set(key, { row, trips: new Set([inTrip]) });
        continue;
      }
      group.trips.add(inTrip);
      // As it was last known.
      if (row.lastAt > group.row.lastAt) group.row = row;
    }
    return [...groups.values()]
      .map(({ row, trips: inTrips }) => ({ ...row, trips: inTrips.size }))
      .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  });

  Parse.Cloud.define('menusFromBefore', async (request): Promise<EarlierMenu[]> => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(earlierInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const trips = await earlierTrips(Parse, user, trip);
    if (!trips.length) return [];
    const [meals, partners, links] = await Promise.all([
      new Parse.Query('Activity')
        .containedIn('trip', trips)
        .equalTo('type', 'meal')
        .notEqualTo('status', 'cancelled')
        .descending('startAt')
        .limit(1000)
        .find(master),
      findAll(new Parse.Query('Partner').containedIn('trip', trips).equalTo('type', 'restaurant')),
      findAll(new Parse.Query('PartnerLink').containedIn('trip', trips)),
    ]);
    const restaurants = new Map(partners.map((p) => [p.id!, p.get('name') as string]));
    const servedBy = new Map<string, string>();
    for (const link of links) {
      const name = restaurants.get(pointerId(link, 'partner')!);
      if (name) for (const step of link.get('activities') as string[]) servedBy.set(step, name);
    }
    const titles = new Map(trips.map((t) => [t.id!, t.get('title') as TranslatableText]));

    const menus = new Map<string, EarlierMenu>();
    for (const meal of meals) {
      if (menus.size >= MAX_MENUS) break;
      const config = mealConfigSchema.safeParse(meal.get('config')).data;
      if (!config?.courses.some((course) => course.dishes.length)) continue;
      const name =
        config.restaurant?.name ??
        servedBy.get(meal.id!) ??
        (meal.get('location') as { name?: string } | undefined)?.name ??
        (meal.get('title') as TranslatableText).default;
      const key = `${config.mealKind}:${plainName(name)}`;
      // The latest first: an older menu of the same place says less.
      if (menus.has(key)) continue;
      menus.set(key, {
        activityId: meal.id!,
        name,
        at: (meal.get('startAt') as Date).toISOString(),
        trip: titles.get(pointerId(meal, 'trip')!)!,
        mealKind: config.mealKind,
        courses: config.courses,
      });
    }
    return [...menus.values()];
  });
}
