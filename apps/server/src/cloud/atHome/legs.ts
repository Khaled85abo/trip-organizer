import {
  defaultTripSettings,
  enabledTravelWays,
  homeLinkEnds,
  legShownByDefault,
  legShowsPlaces,
  OWN_LEG,
  transportConfigSchema,
  travelNeedsChoice,
  type FollowLeg,
  type HomeLeg,
  type OwnJourney,
  type TranslatableText,
  type TravelChoice,
  type TripSettings,
} from '@trip-organizer/shared';
import { joinsStep } from '../actions/actions';
import { findAll, master, type ParseObject } from '../context';
import type { ParseSdk } from '../types';

/**
 * A member's journeys (docs/plans/people-at-home.md, section 4): the one place
 * of this feature that reads the trip's steps. When steps can be hidden from a
 * member (docs/plans/surprise-for-someone.md), they are left out here.
 */
type Said = Record<string, { onboardAt?: string; arrivedAt?: string }>;

export const journeyRow = (Parse: ParseSdk, member: ParseObject) =>
  new Parse.Query('HomeJourney').equalTo('tripMember', member).first(master);

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : null);

/** What the member's choice makes of the group's way of travelling. */
function wayOf(config: ReturnType<typeof transportConfigSchema.parse>, choice?: TravelChoice) {
  if (!travelNeedsChoice(config)) return enabledTravelWays(config)[0] ?? 'group';
  return choice?.way ?? null;
}

export async function legsOf(
  Parse: ParseSdk,
  trip: ParseObject,
  member: ParseObject,
): Promise<HomeLeg[]> {
  const [row, steps, skips, choices] = await Promise.all([
    journeyRow(Parse, member),
    // Somebody who is not coming has no journeys with the group.
    member.get('rsvp') === 'no'
      ? []
      : findAll(new Parse.Query('Activity').equalTo('trip', trip).equalTo('type', 'transport')),
    findAll(new Parse.Query('StepSkip').equalTo('tripMember', member)),
    findAll(new Parse.Query('Choice').equalTo('tripMember', member).equalTo('kind', 'travel')),
  ]);
  const shown = (row?.get('shown') ?? {}) as Record<string, boolean>;
  const said = (row?.get('said') ?? {}) as Said;
  const own = (row?.get('own') ?? []) as OwnJourney[];
  const skipped = new Set(skips.map((s) => (s.get('activity') as ParseObject).id));
  const choiceOf = new Map(
    choices.map((c) => [(c.get('activity') as ParseObject).id, c.get('value') as TravelChoice]),
  );

  const legs: HomeLeg[] = [];
  for (const step of steps) {
    if (skipped.has(step.id) || !(await joinsStep(Parse, step, member))) continue;
    const parsed = transportConfigSchema.safeParse(step.get('config'));
    if (!parsed.success) continue;
    const config = parsed.data;
    const way = wayOf(config, choiceOf.get(step.id));
    // In somebody's car the group's bus number and stops say nothing.
    const mode = way === 'rideshare' ? 'car' : config.mode;
    const places = legShowsPlaces(mode);
    const live = step.get('liveStatus') as { kind?: string; delayMinutes?: number } | undefined;
    const startAt = iso(step.get('startAt'))!;
    const endAt = iso(step.get('endAt'));
    const blocked =
      way === null ? 'undecided' : way === 'own' ? 'ownWay' : step.get('allDay') ? 'noTime' : null;
    legs.push({
      id: step.id!,
      own: false,
      title: step.get('title') as TranslatableText,
      shown: shown[step.id!] ?? legShownByDefault(mode, startAt, endAt),
      blocked,
      mode,
      from: (places && config.from?.name) || null,
      to: (places && config.to?.name) || null,
      number: (places && config.vehicle) || null,
      startAt,
      endAt,
      delayMinutes: (live?.kind === 'delayed' && live.delayMinutes) || null,
      cancelled: step.get('status') === 'cancelled',
      onboardAt: said[step.id!]?.onboardAt ?? null,
      arrivedAt: said[step.id!]?.arrivedAt ?? null,
    });
  }
  for (const journey of own) {
    const id = OWN_LEG + journey.id;
    legs.push({
      id,
      own: true,
      title: null,
      shown: shown[id] ?? true,
      blocked: null,
      mode: journey.mode,
      from: journey.from,
      to: journey.to,
      number: journey.number ?? null,
      startAt: journey.startAt,
      endAt: journey.endAt ?? null,
      delayMinutes: null,
      cancelled: false,
      onboardAt: said[id]?.onboardAt ?? null,
      arrivedAt: said[id]?.arrivedAt ?? null,
    });
  }
  return legs.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
}

/** The journeys those at home may see. */
export const shownLegs = (legs: HomeLeg[]) => legs.filter((l) => l.shown && !l.blocked);

/** Field by field: nothing reaches the page that is not named here. */
export const followLeg = (leg: HomeLeg, index: number): FollowLeg => ({
  key: String(index + 1),
  mode: leg.mode,
  from: leg.from,
  to: leg.to,
  number: leg.number,
  startAt: leg.startAt,
  endAt: leg.endAt,
  delayMinutes: leg.delayMinutes,
  cancelled: leg.cancelled,
  onboardAt: leg.onboardAt,
  arrivedAt: leg.arrivedAt,
});

export const endsOf = (trip: ParseObject, legs: HomeLeg[]) =>
  homeLinkEnds(trip.get('endDate') as Date, legs);

/** Whether the trip lets its members share their journeys (D9), and is not put away. */
export const homeIsOn = (trip: ParseObject): boolean =>
  (({ ...defaultTripSettings, ...(trip.get('settings') ?? {}) }) as TripSettings).atHome &&
  trip.get('status') !== 'archived';
