import {
  summariseTypical,
  type ArchivedHour,
  type GeoPoint,
  type TypicalSummary,
} from '@trip-organizer/shared';
import type { CloudDeps } from '../../types';

/**
 * Open-Meteo (docs/plans/weather-scenes.md#4-data, ADR-0009): the forecast
 * API for today and the days around it, the archive (ERA5) for days gone by
 * and, summarised, for typical weather beyond the forecast. Behind this
 * module so an SMHI adapter can be added. Only a rounded place, a time zone
 * and dates are sent: never a member, never a member's shared location.
 *
 * Sunrise, sunset and day or night are computed in `shared` (weather/sun.ts),
 * so every source answers them the same way.
 */
const USER_AGENT = 'trip-organizer/1 (weather)';
/** Years of records behind typical weather. */
export const TYPICAL_YEARS = 10;

/** One hour as the provider reports it. */
export interface ProviderHour {
  /** The hour's start, milliseconds since the epoch. */
  at: number;
  tempC: number | null;
  code: number | null;
  windMs: number | null;
  gustMs: number | null;
  precipMm: number | null;
  precipChance: number | null;
}

interface OpenMeteoAnswer {
  hourly?: Record<string, (number | string | null)[] | undefined>;
  reason?: string;
}

type WeatherDeps = Pick<CloudDeps, 'config' | 'fetch'>;

function url(base: string, deps: WeatherDeps, params: Record<string, string>): string {
  const u = new URL(base);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (deps.config.WEATHER_API_KEY) u.searchParams.set('apikey', deps.config.WEATHER_API_KEY);
  return u.toString();
}

async function getJson(deps: WeatherDeps, href: string, timeoutMs = 15_000) {
  const res = await deps.fetch(href, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Weather provider answered ${res.status}`);
  return (await res.json()) as OpenMeteoAnswer;
}

const place = (p: GeoPoint) => ({ latitude: p.lat.toFixed(2), longitude: p.lng.toFixed(2) });

const num = (v: number | string | null | undefined) => (typeof v === 'number' ? v : null);

function hoursOf(answer: OpenMeteoAnswer): ProviderHour[] {
  const h = answer.hourly ?? {};
  return (h.time ?? []).map((t, i) => ({
    at: Number(t) * 1000,
    tempC: num(h.temperature_2m?.[i]),
    code: num(h.weather_code?.[i]),
    windMs: num(h.wind_speed_10m?.[i]),
    gustMs: num(h.wind_gusts_10m?.[i]),
    precipMm: num(h.precipitation?.[i]),
    precipChance: num(h.precipitation_probability?.[i]),
  }));
}

const VARIABLES = 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,precipitation';

/** The forecast API's hours for local dates `from`–`to` (recent past included). */
export async function forecastHours(
  deps: WeatherDeps,
  at: GeoPoint,
  timeZone: string,
  from: string,
  to: string,
): Promise<ProviderHour[]> {
  const base = deps.config.WEATHER_URL;
  if (!base) return [];
  const answer = await getJson(
    deps,
    url(base, deps, {
      ...place(at),
      hourly: `${VARIABLES},precipitation_probability`,
      wind_speed_unit: 'ms',
      timeformat: 'unixtime',
      timezone: timeZone,
      start_date: from,
      end_date: to,
    }),
  );
  return hoursOf(answer);
}

/** The archive's hours for local dates `from`–`to`: the weather as it was. */
export async function archiveHours(
  deps: WeatherDeps,
  at: GeoPoint,
  timeZone: string,
  from: string,
  to: string,
): Promise<ProviderHour[]> {
  const base = deps.config.WEATHER_ARCHIVE_URL;
  if (!base) return [];
  const answer = await getJson(
    deps,
    url(base, deps, {
      ...place(at),
      hourly: VARIABLES,
      wind_speed_unit: 'ms',
      timeformat: 'unixtime',
      timezone: timeZone,
      start_date: from,
      end_date: to,
    }),
  );
  return hoursOf(answer);
}

/**
 * Typical weather: the last ten whole years of a place's hours, fetched once
 * (local times in the trip's zone) and summarised per week and hour.
 */
export async function typicalSummary(
  deps: WeatherDeps,
  at: GeoPoint,
  timeZone: string,
  now: Date,
): Promise<TypicalSummary | null> {
  const base = deps.config.WEATHER_ARCHIVE_URL;
  if (!base) return null;
  const lastYear = now.getUTCFullYear() - 1;
  const answer = await getJson(
    deps,
    url(base, deps, {
      ...place(at),
      hourly: 'temperature_2m,weather_code',
      timezone: timeZone,
      start_date: `${lastYear - TYPICAL_YEARS + 1}-01-01`,
      end_date: `${lastYear}-12-31`,
    }),
    60_000,
  );
  const h = answer.hourly ?? {};
  const hours: ArchivedHour[] = (h.time ?? []).map((t, i) => ({
    time: String(t),
    tempC: num(h.temperature_2m?.[i]),
    code: num(h.weather_code?.[i]),
  }));
  return hours.length ? summariseTypical(hours, TYPICAL_YEARS) : null;
}
