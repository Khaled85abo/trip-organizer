import { sunTimes, utcToZonedDate, utcToZonedTime, type GeoPoint } from '@trip-organizer/shared';
import { activityArt } from '@/components/art/kinds';
import {
  outdoorArts,
  itemsForDay,
  type PackingItem,
  type StepWeatherLite,
} from '@/lib/packing/rules';
import type { Timeline, TimelineAction, TimelineActivity } from '@/lib/parse/timeline';
import { endOf, type Point } from '@/lib/trip/points';

/**
 * The day's card (docs/plans/day-companions.md, section 3): in the evening,
 * tomorrow in a few lines with an alarm suggestion and what to have ready; in
 * the morning, what to wear, what the day asks of the member and the sunset
 * when a step outside ends after it. Built on the phone from what the app
 * already holds. Pure, so it is tested without a clock or a screen.
 */
export type BriefKind = 'morning' | 'evening';

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The steps of a local day the member takes part in, in order. */
export function stepsOfDay(points: Point[], day: string): TimelineActivity[] {
  return points
    .filter((p) => p.day === day && p.joined && p.activity.status !== 'cancelled')
    .map((p) => p.activity);
}

/**
 * Which card, if any, and for which day: the evening card from 18:00 (or
 * once the day's last step has ended, from 15:00) until 04:00, about the next
 * day; the morning card from 04:00 until the day's first step starts, at most
 * until noon. Only on days with steps.
 */
export function briefMoment(
  points: Point[],
  timeZone: string,
  now: Date,
): { kind: BriefKind; day: string } | null {
  const today = utcToZonedDate(now, timeZone);
  const hour = Number(utcToZonedTime(now, timeZone).slice(0, 2));
  const todays = stepsOfDay(points, today);
  if (hour < 4) return todays.length ? { kind: 'evening', day: today } : null;
  const tomorrow = addDays(today, 1);
  const dayOver = todays.length > 0 && todays.every((a) => endOf(a) <= now.getTime());
  if ((hour >= 18 || (hour >= 15 && dayOver)) && stepsOfDay(points, tomorrow).length)
    return { kind: 'evening', day: tomorrow };
  if (hour < 12 && todays.length) {
    const first = todays.find((a) => !a.allDay) ?? todays[0]!;
    if (now.getTime() < Date.parse(first.startAt)) return { kind: 'morning', day: today };
  }
  return null;
}

/** An alarm 30 minutes before the first timed step, rounded down to five minutes. */
export function alarmFor(steps: TimelineActivity[]): Date | null {
  const first = steps.find((a) => !a.allDay);
  if (!first) return null;
  const at = Date.parse(first.startAt) - 30 * 60_000;
  return new Date(Math.floor(at / (5 * 60_000)) * 5 * 60_000);
}

export type WearAdvice = 'layers' | 'warm' | 'light' | null;

export interface DayWeather {
  min: { tempC: number; activityId: string };
  max: { tempC: number; activityId: string };
  advice: WearAdvice;
  /** Rain, sleet or a storm at a step outside. */
  wet: boolean;
}

export function dayWeather(
  steps: TimelineActivity[],
  weatherAt: (a: TimelineActivity) => StepWeatherLite | null,
): DayWeather | null {
  let min: DayWeather['min'] | null = null;
  let max: DayWeather['max'] | null = null;
  let wet = false;
  for (const a of steps) {
    const w = weatherAt(a);
    if (!w) continue;
    if (!min || w.tempC < min.tempC) min = { tempC: w.tempC, activityId: a.id };
    if (!max || w.tempC > max.tempC) max = { tempC: w.tempC, activityId: a.id };
    if (
      outdoorArts.has(activityArt(a)) &&
      (w.condition === 'rain' || w.condition === 'sleet' || w.condition === 'thunderstorm')
    )
      wet = true;
  }
  if (!min || !max) return null;
  const advice: WearAdvice =
    max.tempC - min.tempC >= 8
      ? 'layers'
      : max.tempC < 5
        ? 'warm'
        : min.tempC >= 22
          ? 'light'
          : null;
  return { min, max, advice, wet };
}

/** Open to-dos whose deadline falls on the day (at most three, soonest first). */
export function asksOfDay(
  points: Point[],
  day: string,
  timeZone: string,
): { action: TimelineAction; activity: TimelineActivity }[] {
  return points
    .flatMap((p) => p.open.map((action) => ({ action, activity: p.activity })))
    .filter(
      ({ action }) =>
        action.deadline && utcToZonedDate(new Date(action.deadline), timeZone) === day,
    )
    .sort((a, b) => a.action.deadline!.localeCompare(b.action.deadline!))
    .slice(0, 3);
}

/** The sunset, when a step outside on that day ends after it. */
export function sunsetWorry(
  steps: TimelineActivity[],
  day: string,
  fallback: GeoPoint | null,
): { sunset: Date; activityId: string } | null {
  for (const a of steps) {
    if (!outdoorArts.has(activityArt(a))) continue;
    const place = a.location?.geo ?? fallback;
    if (!place) continue;
    const { sunset } = sunTimes(day, place);
    if (sunset && endOf(a) > sunset.getTime()) return { sunset, activityId: a.id };
  }
  return null;
}

export interface DayBrief {
  kind: BriefKind;
  day: string;
  steps: TimelineActivity[];
  alarm: Date | null;
  weather: DayWeather | null;
  asks: { action: TimelineAction; activity: TimelineActivity }[];
  sunset: { sunset: Date; activityId: string } | null;
  ready: PackingItem[];
}

export function buildBrief(
  timeline: Pick<Timeline, 'trip'>,
  points: Point[],
  now: Date,
  weatherAt: (a: TimelineActivity) => StepWeatherLite | null,
  packing: PackingItem[],
): DayBrief | null {
  const tz = timeline.trip.timeZone;
  const moment = briefMoment(points, tz, now);
  if (!moment) return null;
  const steps = stepsOfDay(points, moment.day);
  return {
    ...moment,
    steps,
    alarm: moment.kind === 'evening' ? alarmFor(steps) : null,
    weather: dayWeather(steps, weatherAt),
    asks: asksOfDay(points, moment.day, tz),
    sunset: sunsetWorry(steps, moment.day, timeline.trip.destinationGeo),
    ready: moment.kind === 'evening' ? itemsForDay(packing, moment.day).slice(0, 4) : [],
  };
}
