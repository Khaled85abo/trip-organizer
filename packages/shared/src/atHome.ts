import type { TransportMode } from './modules/configs';

/**
 * People at home (docs/plans/people-at-home.md): a member's journeys for
 * those who are not on the trip. Pure rules for what a journey is at a given
 * moment. The plan and the member's word are never mixed up: by the plan a
 * plane *should have* landed, and only the member's tap makes it *landed*.
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** From when a journey is about to begin: the headline, and the first email. */
export const LEG_SOON_MS = 3 * HOUR;
/** The card on My Trip asks from this long before the start. */
export const LEG_ASK_BEFORE_MS = 2 * HOUR;
/** After this long past the planned arrival, without a word, the page only says what was planned. */
export const LEG_PAST_MS = 12 * HOUR;
/** A tap may come this late: a phone that was off all night. */
const LEG_REPORT_MS = DAY;
/** *Arrived* is emailed this long after the tap, so a slip can be undone. */
export const LEG_GRACE_MS = MINUTE;
/** A new time is worth an email from here on, and at most this often per journey. */
export const LEG_CHANGE_MS = 15 * MINUTE;
export const MAX_LEG_CHANGES = 4;
/** Links live this long after the trip, or the member's last journey. */
export const HOME_LINK_DAYS_AFTER = 3;
export const MAX_HOME_LINKS = 10;
export const MAX_OWN_JOURNEYS = 10;
export const MAX_HOME_EMAILS = 5;

/** What a follower's page needs of a journey, and all it gets. */
export interface FollowLeg {
  /** Its place in the list: never an id of the trip's. */
  key: string;
  mode: TransportMode;
  /** Only for journeys between stations, harbours and airports (D8). */
  from: string | null;
  to: string | null;
  /** SK 1415: to look the flight up. Never a booking reference. */
  number: string | null;
  startAt: string;
  endAt: string | null;
  delayMinutes: number | null;
  cancelled: boolean;
  /** The member's word, when they gave it. */
  onboardAt: string | null;
  arrivedAt: string | null;
}

export const homeReports = ['onboard', 'arrived'] as const;
export type HomeReport = (typeof homeReports)[number];

type Times = Pick<
  FollowLeg,
  'startAt' | 'endAt' | 'delayMinutes' | 'cancelled' | 'onboardAt' | 'arrivedAt'
>;

/** When it is expected to leave and to arrive, with the delay somebody reported. */
export function legTimes(leg: Pick<FollowLeg, 'startAt' | 'endAt' | 'delayMinutes'>) {
  const delay = (leg.delayMinutes ?? 0) * MINUTE;
  return {
    start: Date.parse(leg.startAt) + delay,
    end: leg.endAt ? Date.parse(leg.endAt) + delay : null,
  };
}

/** Ways of travelling whose ends are public places, not the door of a hotel (D8). */
const withPlaces = new Set<TransportMode>(['flight', 'train', 'ferry', 'boat']);
export const legShowsPlaces = (mode: TransportMode): boolean => withPlaces.has(mode);

const farModes = new Set<TransportMode>(['flight', 'train', 'ferry', 'coach']);
/** What the people at home see unless the member says otherwise (D4). */
export function legShownByDefault(
  mode: TransportMode,
  startAt: string | Date,
  endAt: string | Date | null,
): boolean {
  if (farModes.has(mode)) return true;
  return Boolean(endAt) && +new Date(endAt!) - +new Date(startAt) >= 2 * HOUR;
}

/**
 * - `planned`: later; `soon`: within three hours.
 * - `onboard`: the member said so; `underway`: by the plan only.
 * - `due`: it should have arrived and nobody has said so; `past`: that long
 *   ago that only the plan is told.
 * - `arrived`: the member said so.
 */
export type LegPhase =
  'planned' | 'soon' | 'onboard' | 'underway' | 'due' | 'past' | 'arrived' | 'cancelled';

export function legPhase(leg: Times, now: Date | number): LegPhase {
  const t = +now;
  if (leg.arrivedAt) return 'arrived';
  if (leg.cancelled) return 'cancelled';
  const { start, end } = legTimes(leg);
  const late = (end ?? start) + LEG_PAST_MS;
  if (t >= late) return 'past';
  if (end !== null && t >= end) return 'due';
  if (leg.onboardAt) return 'onboard';
  if (t >= start) return 'underway';
  return start - t <= LEG_SOON_MS ? 'soon' : 'planned';
}

/** Every journey with its phase; one that a later journey has overtaken is `past`. */
export function legPhases<T extends Times>(
  legs: T[],
  now: Date | number,
): (T & { phase: LegPhase })[] {
  const begun = legs
    .filter((l) => !l.cancelled && (l.onboardAt || l.arrivedAt || legTimes(l).start <= +now))
    .map((l) => legTimes(l).start);
  const latest = Math.max(-Infinity, ...begun);
  return legs.map((leg) => {
    const phase = legPhase(leg, now);
    const overtaken =
      (phase === 'due' || phase === 'underway' || phase === 'onboard') &&
      legTimes(leg).start < latest;
    return { ...leg, phase: overtaken ? 'past' : phase };
  });
}

const going = new Set<LegPhase>(['onboard', 'underway', 'due']);

/**
 * The journey the page opens with: the one going on; an arrival of the past
 * hour; the one about to begin; an arrival of the past twelve hours; the next
 * one; else the last there was.
 */
export function legInFocus<T extends Times & { phase: LegPhase }>(
  legs: T[],
  now: Date | number,
): T | null {
  const arrivedWithin = (ms: number) =>
    legs.findLast((l) => l.phase === 'arrived' && +now - Date.parse(l.arrivedAt!) < ms);
  return (
    legs.find((l) => going.has(l.phase)) ??
    arrivedWithin(HOUR) ??
    legs.find((l) => l.phase === 'soon') ??
    arrivedWithin(LEG_PAST_MS) ??
    legs.find((l) => l.phase === 'planned') ??
    legs.findLast((l) => l.phase === 'arrived' || l.phase === 'past') ??
    null
  );
}

/** Whether the member can say this now, or could have said it at `at`. */
export function canReportLeg(leg: Times, what: HomeReport, now: Date | number): boolean {
  if (leg.cancelled) return false;
  const t = +now;
  const planned = Date.parse(leg.startAt);
  const { start, end } = legTimes(leg);
  if (t > (end ?? start) + LEG_REPORT_MS) return false;
  // A reported delay can be wrong: the planned time opens it, the later one closes it.
  return what === 'onboard' ? t >= planned - LEG_ASK_BEFORE_MS && !leg.arrivedAt : t >= planned;
}

/** The one thing My Trip asks the member about a journey now; null for most of the time. */
export function legToAsk(leg: Times, now: Date | number): HomeReport | null {
  const phase = legPhase(leg, now);
  if (phase === 'cancelled' || phase === 'arrived' || phase === 'past') return null;
  if (legTimes(leg).start <= +now) return 'arrived';
  return !leg.onboardAt && canReportLeg(leg, 'onboard', now) ? 'onboard' : null;
}

/** When the links stop: three days after the trip's last day, or after a later journey. */
export function homeLinkEnds(
  endDate: Date,
  legs: Pick<FollowLeg, 'startAt' | 'endAt' | 'delayMinutes'>[],
) {
  const last = legs.map((l) => legTimes(l)).map((t) => t.end ?? t.start);
  return new Date(Math.max(endDate.getTime() + DAY, ...last) + HOME_LINK_DAYS_AFTER * DAY);
}
