import { createHash } from 'node:crypto';
import {
  hasNeeds,
  mealConfigSchema,
  mealNeedsChoice,
  ticketedConfigSchema,
  transportConfigSchema,
  type ModuleType,
  type PartnerScope,
  type ProfileSnapshot,
  type TranslatableText,
  type TripConsent,
} from '@trip-organizer/shared';
import { master, stepAudience, type ParseObject } from '../context';
import { mealsToKeep } from '../moments/mealKeeps';
import type { ParseSdk } from '../types';

/**
 * What a partner sees: a plain object built on the server from the link's
 * scopes (ADR-0004, docs/08-privacy-and-security.md#data-minimization-for-partners).
 * Never a Parse object, never a name without `names:read` and the guest's
 * consent, never needs without the guest's consent to share with partners.
 */
export interface GuestNeeds {
  guestNumber: number;
  firstName?: string;
  dietType?: ProfileSnapshot['dietType'];
  dietNote?: string;
  allergies?: ProfileSnapshot['allergies'];
  intolerances?: ProfileSnapshot['intolerances'];
  alcohol?: ProfileSnapshot['alcohol'];
  accessibility?: ProfileSnapshot['accessibility'];
  choice?: { dishes?: Record<string, string>; alcohol?: string; slotId?: string };
  note?: string;
}

export interface ActivityProjection {
  id: string;
  type: ModuleType;
  title: TranslatableText;
  startAt: string;
  endAt: string | null;
  location: { name: string; address?: string; directionsNote?: string } | null;
  status: string;
  liveStatus: { kind: string; text?: string; delayMinutes?: number; at: string } | null;
  transport?: { mode: string; vehicle?: string; operator?: string; from?: string; to?: string };
  menu?: { menuMode: string; askDrinks: boolean; courses: unknown[] };
  slots?: { id: string; startAt: string; capacity: number; label?: string; booked?: number }[];
  headcount?: number;
  dishCounts?: { courseId: string; dishId: string; count: number }[];
  notChosen?: number;
  alcoholFree?: number;
  guests?: GuestNeeds[];
  /** Attending guests whose needs the organizer handles directly (no partner consent). */
  needsNotShared?: number;
  /** Meals to keep for later, where the organizers offer it: a count, never who or why. */
  keptForLater?: number;
  /** Guests who said their meal was not right (the meal check): a count, never who or why. */
  mealIssues?: number;
}

const firstName = (name: unknown) =>
  typeof name === 'string' && name.trim() ? name.trim().split(/\s+/)[0] : undefined;

const attendeesOf = (Parse: ParseSdk, trip: ParseObject, activity: ParseObject) =>
  stepAudience(Parse, trip, activity, 'attending');

export async function projectActivity(
  Parse: ParseSdk,
  trip: ParseObject,
  activity: ParseObject,
  scopes: readonly PartnerScope[],
): Promise<ActivityProjection> {
  const has = (scope: PartnerScope) => scopes.includes(scope);
  const type = activity.get('type') as ModuleType;
  const live = activity.get('liveStatus') as
    { kind: string; text?: string; delayMinutes?: number; at: Date | string } | undefined;
  const view: ActivityProjection = {
    id: activity.id!,
    type,
    title: activity.get('title') as TranslatableText,
    startAt: (activity.get('startAt') as Date).toISOString(),
    endAt: (activity.get('endAt') as Date | undefined)?.toISOString() ?? null,
    location: (activity.get('location') as ActivityProjection['location']) ?? null,
    status: activity.get('status') as string,
    liveStatus: live
      ? { ...live, at: live.at instanceof Date ? live.at.toISOString() : String(live.at) }
      : null,
  };

  if (type === 'transport') {
    const c = transportConfigSchema.parse(activity.get('config'));
    view.transport = {
      mode: c.mode,
      ...(c.vehicle ? { vehicle: c.vehicle } : {}),
      ...(c.operator ? { operator: c.operator } : {}),
      ...(c.from ? { from: c.from.name } : {}),
      ...(c.to ? { to: c.to.name } : {}),
    };
  }
  const meal = type === 'meal' ? mealConfigSchema.parse(activity.get('config')) : null;
  if (meal)
    view.menu = { menuMode: meal.menuMode, askDrinks: meal.askDrinks, courses: meal.courses };
  const ticketed = type === 'ticketed' ? ticketedConfigSchema.parse(activity.get('config')) : null;
  if (ticketed) view.slots = ticketed.slots.map((s) => ({ ...s }));

  const needsCounts = has('headcount:read') || has('choices:read') || has('dietary:read');
  if (!needsCounts || view.status === 'cancelled') return view;

  const attendees = await attendeesOf(Parse, trip, activity);
  if (has('headcount:read')) view.headcount = attendees.length;
  const attending = new Map(attendees.map((m) => [m.id!, m]));
  if (meal && has('headcount:read')) {
    const kept = await mealsToKeep(Parse, activity, new Set(attending.keys()));
    if (kept !== null) view.keptForLater = kept;
  }

  const choices = (
    await new Parse.Query('Choice').equalTo('activity', activity).limit(10_000).find(master)
  ).filter((c) => attending.has((c.get('tripMember') as ParseObject).id!));
  const choiceOf = new Map(choices.map((c) => [(c.get('tripMember') as ParseObject).id!, c]));

  if (has('choices:read')) {
    // A set menu or buffet without a drinks question has nothing to count.
    if (meal && mealNeedsChoice(meal)) {
      const counts = new Map<string, number>();
      for (const c of choices) {
        for (const [courseId, dishId] of Object.entries(
          (c.get('value') as { dishes?: Record<string, string> }).dishes ?? {},
        )) {
          const key = `${courseId}/${dishId}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
      }
      view.dishCounts = [...counts].map(([key, count]) => {
        const [courseId = '', dishId = ''] = key.split('/');
        return { courseId, dishId, count };
      });
      view.notChosen = attendees.length - choices.length;
    }
    if (ticketed && view.slots) {
      for (const slot of view.slots) {
        slot.booked = choices.filter(
          (c) => (c.get('value') as { slotId?: string }).slotId === slot.id,
        ).length;
      }
    }
  }

  if (has('dietary:read') || has('choices:read')) {
    const privateRows = await new Parse.Query('TripMemberPrivate')
      .containedIn('tripMember', attendees)
      .limit(10_000)
      .find(master);
    const privateOf = new Map(
      privateRows.map((r) => [(r.get('tripMember') as ParseObject).id!, r]),
    );
    const guests: GuestNeeds[] = [];
    let notShared = 0;
    let alcoholFree = 0;

    for (const member of attendees) {
      const row = privateOf.get(member.id!);
      const consent = row?.get('consent') as TripConsent | undefined;
      const shared = Boolean(consent?.partners && !consent.withdrawnAt);
      const snapshot = shared
        ? (row?.get('profileSnapshot') as ProfileSnapshot | undefined)
        : undefined;
      const choice = choiceOf.get(member.id!);
      const choiceValue = choice?.get('value') as GuestNeeds['choice'] | undefined;
      const note = choice?.get('note') as string | undefined;

      if (meal?.askDrinks ? choiceValue?.alcohol === 'no' : snapshot?.alcohol === 'no')
        alcoholFree += 1;

      const guestNeedsShown = has('dietary:read') && snapshot && hasNeeds(snapshot);
      if (has('dietary:read') && !shared) notShared += 1;
      if (!guestNeedsShown && !note) continue;

      const guest: GuestNeeds = {
        guestNumber: (member.get('guestNumber') as number | undefined) ?? 0,
      };
      if (has('names:read') && consent?.partnerNames && !consent.withdrawnAt) {
        const name = firstName(member.get('displayName'));
        if (name) guest.firstName = name;
      }
      if (guestNeedsShown && snapshot) {
        guest.dietType = snapshot.dietType;
        if (snapshot.dietNote) guest.dietNote = snapshot.dietNote;
        if (snapshot.allergies?.length) guest.allergies = snapshot.allergies;
        if (snapshot.intolerances?.length) guest.intolerances = snapshot.intolerances;
        guest.alcohol = snapshot.alcohol;
        if (Object.values(snapshot.accessibility ?? {}).some(Boolean))
          guest.accessibility = snapshot.accessibility;
      }
      if (has('choices:read') && choiceValue) guest.choice = choiceValue;
      if (note) guest.note = note;
      guests.push(guest);
    }
    guests.sort((a, b) => a.guestNumber - b.guestNumber);
    if (has('dietary:read')) view.needsNotShared = notShared;
    if (has('dietary:read') || has('choices:read')) {
      view.guests = guests;
      view.alcoholFree = alcoholFree;
    }
  }
  if (meal && has('dietary:read')) {
    view.mealIssues = await new Parse.Query('MealCheck')
      .equalTo('activity', activity)
      .equalTo('ok', false)
      .count(master);
  }
  return view;
}

/**
 * A compact fingerprint of what the partner saw, for the "changes since you
 * last looked" banner. Guests are keyed by number, never by name.
 */
export type Digest = Record<
  string,
  {
    time: string;
    place: string;
    status: string;
    headcount?: number;
    kept?: number;
    dishes?: Record<string, number>;
    menu?: string;
    guests?: Record<string, string>;
  }
>;

const hash = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 12);

export function digestOf(activities: ActivityProjection[]): Digest {
  return Object.fromEntries(
    activities.map((a) => [
      a.id,
      {
        time: `${a.startAt}/${a.endAt ?? ''}`,
        place: a.location?.name ?? '',
        status: a.status,
        ...(a.headcount !== undefined ? { headcount: a.headcount } : {}),
        ...(a.keptForLater ? { kept: a.keptForLater } : {}),
        ...(a.dishCounts
          ? {
              dishes: Object.fromEntries(
                a.dishCounts.map((d) => [`${d.courseId}/${d.dishId}`, d.count]),
              ),
            }
          : {}),
        ...(a.menu ? { menu: hash(a.menu.courses) } : {}),
        ...(a.guests
          ? {
              guests: Object.fromEntries(
                a.guests.map((g) => [String(g.guestNumber), hash({ ...g, firstName: undefined })]),
              ),
            }
          : {}),
      },
    ]),
  );
}

export type ChangeItem =
  | { activityId: string; kind: 'time' | 'place' | 'status' | 'menu' | 'added' }
  | { activityId: string; kind: 'headcount' | 'kept'; from: number; to: number }
  | { activityId: string; kind: 'dish'; dish: string; from: number; to: number }
  | { activityId: string; kind: 'guest_added' | 'guest_changed' | 'guest_removed'; guest: number };

export function diffDigests(before: Digest | undefined, after: Digest): ChangeItem[] {
  if (!before) return [];
  const changes: ChangeItem[] = [];
  for (const [activityId, now] of Object.entries(after)) {
    const then = before[activityId];
    if (!then) {
      changes.push({ activityId, kind: 'added' });
      continue;
    }
    if (then.time !== now.time) changes.push({ activityId, kind: 'time' });
    if (then.place !== now.place) changes.push({ activityId, kind: 'place' });
    if (then.status !== now.status) changes.push({ activityId, kind: 'status' });
    if (then.menu !== now.menu && then.menu && now.menu) changes.push({ activityId, kind: 'menu' });
    if (
      then.headcount !== undefined &&
      now.headcount !== undefined &&
      then.headcount !== now.headcount
    )
      changes.push({ activityId, kind: 'headcount', from: then.headcount, to: now.headcount });
    if ((then.kept ?? 0) !== (now.kept ?? 0))
      changes.push({ activityId, kind: 'kept', from: then.kept ?? 0, to: now.kept ?? 0 });
    if (then.dishes && now.dishes) {
      for (const dish of new Set([...Object.keys(then.dishes), ...Object.keys(now.dishes)])) {
        const from = then.dishes[dish] ?? 0;
        const to = now.dishes[dish] ?? 0;
        if (from !== to) changes.push({ activityId, kind: 'dish', dish, from, to });
      }
    }
    if (then.guests && now.guests) {
      for (const guest of new Set([...Object.keys(then.guests), ...Object.keys(now.guests)])) {
        const a = then.guests[guest];
        const b = now.guests[guest];
        if (a === b) continue;
        const kind = !a ? 'guest_added' : !b ? 'guest_removed' : 'guest_changed';
        changes.push({ activityId, kind, guest: Number(guest) });
      }
    }
  }
  return changes;
}
