import { z } from 'zod';
import type { GeoPoint } from '../schemas/geo';
import { objectIdSchema } from '../schemas/ids';
import { utcToZonedDate, zonedDateTimeToUtc } from '../time';
import type { WeatherIntensity } from './conditions';
import type { Season, WeatherCondition } from './scenes';

/**
 * Which weather a step shows (docs/plans/weather-scenes.md, 2.3 and 2.5): the
 * place, the moment, the source (forecast, recorded or typical) and the season.
 */

/** Days from today the forecast reaches; beyond, typical weather from ten years of records. */
export const FORECAST_DAYS = 16;

export const weatherSources = ['forecast', 'recorded', 'typical'] as const;
export type WeatherSource = (typeof weatherSources)[number];

/** Whole days from one calendar date (`YYYY-MM-DD`) to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Before today: as it was; from today for `FORECAST_DAYS` days: the forecast; then typical. */
export function weatherSourceFor(isoDate: string, today: string): WeatherSource {
  if (isoDate < today) return 'recorded';
  return daysBetween(today, isoDate) < FORECAST_DAYS ? 'forecast' : 'typical';
}

/**
 * The season by the date in the trip's time zone: March to May is spring in
 * the north, and the seasons turn six months round south of the equator.
 */
export function seasonAt(at: Date, timeZone: string, lat = 0): Season {
  const month = Number(utcToZonedDate(at, timeZone).slice(5, 7));
  const m = lat < 0 ? ((month + 5) % 12) + 1 : month;
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

/** The step's own place, else the trip's destination; none means no weather. */
export function weatherPlace(
  stepGeo: GeoPoint | null | undefined,
  destinationGeo: GeoPoint | null | undefined,
): GeoPoint | null {
  return stepGeo ?? destinationGeo ?? null;
}

/** About a kilometre: what leaves the installation, and the cache key. */
export function roundPlace(place: GeoPoint): GeoPoint {
  const round = (n: number) => Math.round(n * 100) / 100;
  return { lat: round(place.lat), lng: round(place.lng) };
}

export function placeKey(place: GeoPoint): string {
  const { lat, lng } = roundPlace(place);
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

/**
 * The moment a step's weather is for: its start; the current moment while it
 * is happening; midday for an all-day step.
 */
export function weatherMoment(
  step: { startAt: string; endAt: string | null; allDay?: boolean },
  timeZone: string,
  now: Date,
): Date {
  const start = new Date(step.startAt);
  if (step.allDay) return zonedDateTimeToUtc(utcToZonedDate(start, timeZone), '12:00', timeZone);
  const end = step.endAt ? new Date(step.endAt) : null;
  if (end && now >= start && now < end) return now;
  return start;
}

/** One hour of weather at a place, as `tripWeather` returns it. */
export interface WeatherHour {
  /** The hour's start, ISO (UTC). */
  at: string;
  tempC: number;
  condition: WeatherCondition;
  intensity: WeatherIntensity | null;
  isDay: boolean;
  windMs: number | null;
  gustMs: number | null;
  precipMm: number | null;
  /** Chance of precipitation, 0–100; forecasts only. */
  precipChance: number | null;
  source: WeatherSource;
}

export interface WeatherDay {
  /** The place's calendar day in the trip's time zone. */
  date: string;
  sunrise: string | null;
  sunset: string | null;
  hours: WeatherHour[];
}

export interface PlaceWeather {
  /** `placeKey` of the rounded place. */
  key: string;
  place: GeoPoint;
  days: WeatherDay[];
}

/** The hour a moment falls in: the last hour starting at or before it. */
export function hourAt(hours: WeatherHour[], at: Date): WeatherHour | null {
  const t = at.getTime();
  let found: WeatherHour | null = null;
  for (const hour of hours) {
    if (Date.parse(hour.at) <= t) found = hour;
    else break;
  }
  // Before the first hour of the day: that first hour stands for it.
  return found ?? hours[0] ?? null;
}

/** At most a month of days per call. */
export const tripWeatherInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((v) => !v.from || !v.to || v.to >= v.from, {
    message: 'to cannot be before from',
    path: ['to'],
  })
  .refine((v) => !v.from || !v.to || daysBetween(v.from, v.to) < 31, {
    message: 'At most 31 days at a time',
    path: ['to'],
  });
export type TripWeatherInput = z.input<typeof tripWeatherInputSchema>;
