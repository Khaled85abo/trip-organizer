import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  type CalculationParameters,
} from 'adhan';
import { sunElevation, utcToZonedDate, type GeoPoint } from '@trip-organizer/shared';
import type { Point } from '@/lib/trip/points';
import type { PrayerMethod } from './settings';

/**
 * Prayer times worked out on the phone (docs/plans/shared-moments.md, section
 * 4) with `adhan`, which is checked against published timetables. Pure.
 */
export const prayers = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Prayer = (typeof prayers)[number];

export interface PrayerDay {
  /** `YYYY-MM-DD`, the place's own date. */
  date: string;
  times: Record<Prayer, Date>;
  /** The night is too light there for the usual rule: Fajr and Isha divide it instead. */
  lightNight: boolean;
}

/** The Kaaba in Mecca. */
export const KAABA: GeoPoint = { lat: 21.4225, lng: 39.8262 };

const parametersOf: Record<PrayerMethod, () => CalculationParameters> = {
  mwl: CalculationMethod.MuslimWorldLeague,
  ummAlQura: CalculationMethod.UmmAlQura,
  egypt: CalculationMethod.Egyptian,
  karachi: CalculationMethod.Karachi,
  dubai: CalculationMethod.Dubai,
  qatar: CalculationMethod.Qatar,
  kuwait: CalculationMethod.Kuwait,
  singapore: CalculationMethod.Singapore,
  turkey: CalculationMethod.Turkey,
  tehran: CalculationMethod.Tehran,
  northAmerica: CalculationMethod.NorthAmerica,
};

/** Whether a day is in Ramadan, by the Umm al-Qura calendar. */
export function isRamadan(date: string): boolean {
  const month = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
    month: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
  return month.replace(/\D/g, '') === '9';
}

export function prayerDay(
  date: string,
  place: GeoPoint,
  { method, lateAsr }: { method: PrayerMethod; lateAsr: boolean },
): PrayerDay {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const at = new Coordinates(place.lat, place.lng);
  const params = parametersOf[method]();
  params.madhab = lateAsr ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(at);
  // Where the sun does not set or rise at all: as in the nearest place where it does.
  params.polarCircleResolution = PolarCircleResolution.AqrabBalad;
  // In Ramadan, Umm al-Qura's Isha is two hours after sunset instead of one and a half.
  if (method === 'ummAlQura' && isRamadan(date)) params.adjustments.isha = 30;
  // The library reads the day from the phone's own clock, so it is given as that.
  const t = new PrayerTimes(at, new Date(y, m - 1, d), params);
  const midnight = new Date(t.dhuhr.getTime() - 12 * 3_600_000);
  return {
    date,
    times: {
      fajr: t.fajr,
      sunrise: t.sunrise,
      dhuhr: t.dhuhr,
      asr: t.asr,
      maghrib: t.maghrib,
      isha: t.isha,
    },
    lightNight: sunElevation(midnight, place) > -params.fajrAngle,
  };
}

/** What comes next: a prayer today, or the first of tomorrow. Sunrise ends Fajr; it is no prayer. */
export function nextPrayer(
  today: PrayerDay,
  tomorrow: PrayerDay,
  now: Date,
): { prayer: Prayer; at: Date } {
  for (const prayer of prayers)
    if (prayer !== 'sunrise' && today.times[prayer] > now)
      return { prayer, at: today.times[prayer] };
  return { prayer: 'fajr', at: tomorrow.times.fajr };
}

/** For who fasts: when eating ends or begins next. */
export function nextFastTime(
  today: PrayerDay,
  tomorrow: PrayerDay,
  now: Date,
): { kind: 'suhoor' | 'iftar'; at: Date } {
  if (now < today.times.fajr) return { kind: 'suhoor', at: today.times.fajr };
  if (now < today.times.maghrib) return { kind: 'iftar', at: today.times.maghrib };
  return { kind: 'suhoor', at: tomorrow.times.fajr };
}

export interface PrayerPlace {
  geo: GeoPoint;
  /** The step's place, or the trip's destination. */
  name: string | null;
}

/**
 * Where the member is on a day of the trip, as far as the plan knows: at the
 * step that runs or last began, else at the next one, else the destination.
 * `at` is now for today, and midday for the other days.
 */
export function placeOf(
  points: Point[],
  at: Date,
  destination: PrayerPlace | null,
): PrayerPlace | null {
  const located = points.filter(
    (p) => p.joined && p.activity.status !== 'cancelled' && p.activity.location?.geo,
  );
  const started = located.filter((p) => new Date(p.activity.startAt) <= at).at(-1);
  const step = started ?? located[0];
  if (!step) return destination;
  return { geo: step.activity.location!.geo!, name: step.activity.location!.name };
}

/** The trip's days, `YYYY-MM-DD`, in its own time zone. */
export function tripDays(trip: { startDate: string; endDate: string; timeZone: string }): string[] {
  const last = utcToZonedDate(new Date(trip.endDate), trip.timeZone);
  const days: string[] = [];
  let day = utcToZonedDate(new Date(trip.startDate), trip.timeZone);
  while (day <= last && days.length < 370) {
    days.push(day);
    day = nextDay(day);
  }
  return days;
}

export const nextDay = (date: string) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
