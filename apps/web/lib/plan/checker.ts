import {
  distanceMeters,
  sunTimes,
  utcToZonedDate,
  utcToZonedTime,
  type CountryInfo,
  type FacilityNeed,
  type GeoPoint,
  type TripHoliday,
} from '@trip-organizer/shared';
import { activityArt } from '@/components/art/kinds';
import { outdoorArts } from '@/lib/packing/rules';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { endOf } from '@/lib/trip/points';

/**
 * The plan checker (docs/plans/day-companions.md, section 7): compares the
 * plan with the real world (time on foot, the sunset, holidays and closures,
 * the group's needs, choices still missing) and says what to look at. Runs in
 * the organizer's browser. Pure and tested. A finding's key carries its
 * step's last change, so a dismissed finding comes back when the step changes.
 */
export const findingKinds = [
  'overlap',
  'tightTransfer',
  'afterSunset',
  'holiday',
  'eve',
  'ramadan',
  'friday',
  'longWalk',
  'stairs',
  'noStepFree',
  'choicesMissing',
] as const;
export type FindingKind = (typeof findingKinds)[number];

export interface Finding {
  key: string;
  kind: FindingKind;
  activityId: string | null;
  /** The step before, for overlaps and transfers. */
  previousId?: string;
  values: Record<string, string | number>;
}

export interface CompletionAction {
  id: string;
  activityId: string | null;
  kind: string;
  deadline: string | null;
  closedAt: string | null;
  audience: number;
  done: number;
}

export interface CheckInput {
  activities: TimelineActivity[];
  timeZone: string;
  destinationGeo: GeoPoint | null;
  country: CountryInfo | null;
  countryCode: string | null;
  holidays: TripHoliday[];
  needs: Partial<Record<FacilityNeed, number>> | null;
  actions: CompletionAction[];
  dismissed: readonly string[];
  now: Date;
}

/** Walking pace for transfers: 4.5 km/h along streets about 30 % longer than the straight line. */
const WALK_M_PER_MIN = 75;
const DETOUR = 1.3;
const SLACK_MIN = 5;
const LONG_WALK_M = 3000;
/** Farther than this the group rides, so time on foot is not the question. */
export const WALKABLE_M = 3000;
const MIN = 60_000;

export function walkMinutes(meters: number): number {
  return Math.ceil((meters * DETOUR) / WALK_M_PER_MIN) + SLACK_MIN;
}

/** A short, stable fingerprint of when a step last changed. */
export function stamp(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The month of the Islamic (Umm al-Qura) calendar at a moment: 9 is Ramadan. */
export function islamicMonth(at: Date, timeZone: string): number {
  const part = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', timeZone })
    .formatToParts(at)
    .find((p) => p.type === 'month');
  return Number(part?.value ?? 0);
}

/** Sweden's eves, when most of the country stops: Christmas, New Year and Midsummer. */
export function swedishEve(day: string): 'christmas' | 'newYear' | 'midsummer' | null {
  const md = day.slice(5);
  if (md === '12-24') return 'christmas';
  if (md === '12-31') return 'newYear';
  const d = new Date(`${day}T12:00:00Z`);
  if (d.getUTCMonth() === 5 && d.getUTCDay() === 5 && d.getUTCDate() >= 19 && d.getUTCDate() <= 25)
    return 'midsummer';
  return null;
}

const sightsOrVisits = (a: TimelineActivity) => a.type !== 'meal' && a.type !== 'transport';

export function checkPlan(input: CheckInput): Finding[] {
  const tz = input.timeZone;
  const out: Finding[] = [];
  const steps = input.activities
    .filter((a) => a.status !== 'cancelled')
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
  const timed = steps.filter((a) => !a.allDay);
  const dayOf = (a: TimelineActivity) => utcToZonedDate(new Date(a.startAt), tz);
  const key = (kind: FindingKind, ...parts: string[]) => [kind, ...parts].join(':');

  // Time: overlaps and transfers between consecutive steps the whole group takes.
  const together = timed.filter((a) => a.participation === 'everyone');
  for (let i = 1; i < together.length; i++) {
    const a = together[i - 1]!;
    const b = together[i]!;
    if (dayOf(a) !== dayOf(b)) continue;
    const gapMin = (Date.parse(b.startAt) - endOf(a)) / MIN;
    const both = stamp(a.updatedAt + b.updatedAt);
    if (a.endAt && gapMin < -SLACK_MIN) {
      out.push({
        key: key('overlap', b.id, both),
        kind: 'overlap',
        activityId: b.id,
        previousId: a.id,
        values: {},
      });
      continue;
    }
    const from = a.location?.geo;
    const to = b.location?.geo;
    if (!from || !to || a.type === 'transport' || b.type === 'transport') continue;
    const meters = distanceMeters(from, to);
    if (meters < 300 || meters > WALKABLE_M) continue;
    const need = walkMinutes(meters);
    if (gapMin >= 0 && need > gapMin)
      out.push({
        key: key('tightTransfer', b.id, both),
        kind: 'tightTransfer',
        activityId: b.id,
        previousId: a.id,
        values: { need, gap: Math.max(0, Math.round(gapMin)) },
      });
  }

  for (const a of timed) {
    const day = dayOf(a);
    const place = a.location?.geo ?? input.destinationGeo;
    // An outdoor step that ends after dark.
    if (place && outdoorArts.has(activityArt(a))) {
      const { sunset } = sunTimes(day, place);
      if (
        sunset &&
        endOf(a) > sunset.getTime() &&
        Date.parse(a.startAt) < sunset.getTime() + 3 * 60 * MIN
      )
        out.push({
          key: key('afterSunset', a.id, stamp(a.updatedAt)),
          kind: 'afterSunset',
          activityId: a.id,
          values: { time: sunset.toISOString() },
        });
    }
    // A meal in daylight during Ramadan, where it shapes the day.
    if (
      input.country?.ramadan &&
      a.type === 'meal' &&
      place &&
      islamicMonth(new Date(a.startAt), tz) === 9
    ) {
      const { sunrise, sunset } = sunTimes(day, place);
      const t = Date.parse(a.startAt);
      if (sunrise && sunset && t > sunrise.getTime() && t < sunset.getTime())
        out.push({
          key: key('ramadan', a.id, stamp(a.updatedAt)),
          kind: 'ramadan',
          activityId: a.id,
          values: {},
        });
    }
  }

  // Days: holidays, Sweden's eves and Friday prayer, once per day.
  const firstOfDay = new Map<string, TimelineActivity>();
  for (const a of steps) if (!firstOfDay.has(dayOf(a))) firstOfDay.set(dayOf(a), a);
  for (const [day, a] of firstOfDay) {
    const holiday = input.holidays.find((h) => h.date === day);
    if (holiday)
      out.push({
        key: key('holiday', day),
        kind: 'holiday',
        activityId: a.id,
        values: { date: day, name: holiday.localName || holiday.name },
      });
    const eve = input.countryCode === 'SE' ? swedishEve(day) : null;
    if (eve && !holiday)
      out.push({ key: key('eve', day), kind: 'eve', activityId: a.id, values: { date: day, eve } });
  }
  if (input.country?.friday) {
    const fridays = new Set<string>();
    for (const a of timed) {
      const day = dayOf(a);
      if (fridays.has(day) || new Date(`${day}T12:00:00Z`).getUTCDay() !== 5 || !sightsOrVisits(a))
        continue;
      const start = utcToZonedTime(new Date(a.startAt), tz);
      const end = utcToZonedTime(new Date(endOf(a)), tz);
      if (start < '13:30' && end > '11:30') {
        fridays.add(day);
        out.push({
          key: key('friday', day),
          kind: 'friday',
          activityId: a.id,
          values: { date: day },
        });
      }
    }
  }

  // People: counts from the travel profiles, never names.
  const slow = (input.needs?.reducedMobility ?? 0) + (input.needs?.wheelchair ?? 0);
  const wheels = input.needs?.wheelchair ?? 0;
  for (const a of steps) {
    const f = a.facilities;
    if (!f) continue;
    const s = stamp(a.updatedAt);
    if (slow && (f.walkMeters ?? 0) > LONG_WALK_M)
      out.push({
        key: key('longWalk', a.id, s),
        kind: 'longWalk',
        activityId: a.id,
        values: { km: Math.round((f.walkMeters ?? 0) / 100) / 10, count: slow },
      });
    if (slow && (f.terrain === 'stairs' || f.terrain === 'steep'))
      out.push({
        key: key('stairs', a.id, s),
        kind: 'stairs',
        activityId: a.id,
        values: { count: slow },
      });
    if (wheels && f.items?.some((e) => e.kind === 'stepFree' && e.status === 'no'))
      out.push({
        key: key('noStepFree', a.id, s),
        kind: 'noStepFree',
        activityId: a.id,
        values: { count: wheels },
      });
  }

  // Choices closing within three days with members still missing.
  const soon = input.now.getTime() + 3 * 24 * 60 * MIN;
  for (const action of input.actions) {
    if (action.kind !== 'choose' || action.closedAt || !action.deadline || !action.activityId)
      continue;
    const at = Date.parse(action.deadline);
    const missing = action.audience - action.done;
    if (at > input.now.getTime() && at <= soon && missing > 0)
      out.push({
        key: key('choicesMissing', action.id, stamp(action.deadline)),
        kind: 'choicesMissing',
        activityId: action.activityId,
        values: { missing, when: action.deadline },
      });
  }

  const dismissed = new Set(input.dismissed);
  return out.filter((f) => !dismissed.has(f.key));
}
