import {
  daysBetween,
  lightAt,
  placeKey,
  resolveCondition,
  roundPlace,
  sunTimes,
  tripWeatherInputSchema,
  typicalAt,
  utcToZonedDate,
  weatherSourceFor,
  zonedDateTimeToUtc,
  type GeoPoint,
  type PlaceWeather,
  type TypicalSummary,
  type WeatherDay,
  type WeatherHour,
  type WeatherSource,
} from '@trip-organizer/shared';
import { master, requireUser, tripAccess, type ParseObject } from '../../context';
import { parseInput } from '../../errors';
import type { CloudDeps, ParseSdk } from '../../types';
import { archiveHours, forecastHours, typicalSummary, type ProviderHour } from './openMeteo';

/**
 * `tripWeather` (docs/plans/weather-scenes.md#4-data): the weather at every
 * place of a trip, hour by hour, for up to a month of its days. Members only,
 * archived trips included (memories show the day as it was). Forecasts are
 * refreshed after an hour and kept six more for when the provider fails; days
 * gone by and typical weather are kept a year. A provider failure leaves the
 * hours out, never fails the call: the app then shows no weather.
 */
const HOUR_MS = 3_600_000;
const FRESH_MS = HOUR_MS;
const STALE_MS = 6 * HOUR_MS;
const YEAR_MS = 365 * 24 * HOUR_MS;
/** Days before today the forecast API covers; older days come from the archive. */
export const RECENT_DAYS = 7;
const FORECAST_AHEAD_DAYS = 15;
/** Outgoing calls stay bounded however many places a trip has. */
const MAX_PLACES = 12;

const addDays = (isoDate: string, days: number) =>
  new Date(Date.parse(`${isoDate}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function datesFrom(from: string, to: string): string[] {
  const n = daysBetween(from, to);
  return Array.from({ length: n + 1 }, (_, i) => addDays(from, i));
}

/** Reads a place's weather for some days, from the cache or the provider. */
export function weatherReader(Parse: ParseSdk, deps: CloudDeps) {
  const readCache = async (keys: string[]) => {
    const rows = await new Parse.Query('WeatherCache')
      .containedIn('key', keys)
      .limit(keys.length)
      .find(master);
    return new Map(rows.map((r) => [r.get('key') as string, r]));
  };

  const writeCache = async (
    key: string,
    kind: string,
    data: Record<string, unknown>,
    keepMs: number,
    existing?: ParseObject,
  ) => {
    const row = existing ?? new Parse.Object('WeatherCache');
    const now = Date.now();
    row.set({ key, kind, data, fetchedAt: new Date(now), purgeAt: new Date(now + keepMs) });
    if (!existing) row.setACL(new Parse.ACL());
    // Two calls racing for the same place: the second loses on the unique key, harmlessly.
    await row.save(null, master).catch(() => undefined);
  };

  const byDate = (hours: ProviderHour[], timeZone: string) => {
    const days: Record<string, ProviderHour[]> = {};
    for (const h of hours) (days[utcToZonedDate(new Date(h.at), timeZone)] ??= []).push(h);
    return days;
  };

  const toHours = (raw: ProviderHour[], source: WeatherSource, at: GeoPoint): WeatherHour[] =>
    raw.flatMap((h) => {
      if (h.tempC === null || h.code === null) return [];
      const { condition, intensity } = resolveCondition({ ...h, code: h.code });
      return [
        {
          at: new Date(h.at).toISOString(),
          tempC: Math.round(h.tempC * 10) / 10,
          condition,
          intensity,
          isDay: lightAt(new Date(h.at + 30 * 60_000), at) === 'day',
          windMs: h.windMs,
          gustMs: h.gustMs,
          precipMm: h.precipMm,
          precipChance: h.precipChance,
          source,
        },
      ];
    });

  /** The forecast row of a place: today ± the forecast API's reach. */
  const forecastDays = async (at: GeoPoint, timeZone: string, today: string) => {
    const key = `forecast:${timeZone}:${placeKey(at)}`;
    const cached = (await readCache([key])).get(key);
    const age = cached ? Date.now() - (cached.get('fetchedAt') as Date).getTime() : Infinity;
    const cachedDays = () =>
      (cached?.get('data') as { days?: Record<string, ProviderHour[]> } | undefined)?.days ?? {};
    if (age < FRESH_MS) return cachedDays();
    try {
      const hours = await forecastHours(
        deps,
        at,
        timeZone,
        addDays(today, -RECENT_DAYS),
        addDays(today, FORECAST_AHEAD_DAYS),
      );
      const days = byDate(hours, timeZone);
      await writeCache(key, 'forecast', { days }, STALE_MS, cached);
      return days;
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Weather forecast failed');
      return age < STALE_MS ? cachedDays() : {};
    }
  };

  /** Days older than the forecast API's reach, one cached row per day. */
  const recordedDays = async (at: GeoPoint, timeZone: string, dates: string[]) => {
    if (!dates.length) return {};
    const keyOf = (date: string) => `recorded:${timeZone}:${placeKey(at)}:${date}`;
    const cached = await readCache(dates.map(keyOf));
    const days: Record<string, ProviderHour[]> = {};
    const missing: string[] = [];
    for (const date of dates) {
      const row = cached.get(keyOf(date));
      if (row) days[date] = (row.get('data') as { hours: ProviderHour[] }).hours;
      else missing.push(date);
    }
    if (!missing.length) return days;
    try {
      const fetched = byDate(
        await archiveHours(deps, at, timeZone, missing[0]!, missing[missing.length - 1]!),
        timeZone,
      );
      for (const date of missing) {
        const hours = fetched[date];
        // The archive lags a few days: keep only days it has complete.
        if (!hours?.length || hours.some((h) => h.tempC === null || h.code === null)) continue;
        days[date] = hours;
        await writeCache(keyOf(date), 'recorded', { hours }, YEAR_MS);
      }
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Weather archive failed');
    }
    return days;
  };

  const typical = async (at: GeoPoint, timeZone: string): Promise<TypicalSummary | null> => {
    const key = `typical:${timeZone}:${placeKey(at)}`;
    const cached = (await readCache([key])).get(key);
    if (cached) return cached.get('data') as TypicalSummary;
    try {
      const summary = await typicalSummary(deps, at, timeZone, new Date());
      if (summary) await writeCache(key, 'typical', { ...summary }, YEAR_MS);
      return summary;
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Typical weather failed');
      return null;
    }
  };

  const typicalHours = (
    summary: TypicalSummary | null,
    date: string,
    timeZone: string,
    at: GeoPoint,
  ): WeatherHour[] => {
    if (!summary) return [];
    const seen = new Set<string>();
    return Array.from({ length: 24 }, (_, hour): WeatherHour | null => {
      const when = zonedDateTimeToUtc(date, `${String(hour).padStart(2, '0')}:00`, timeZone);
      const cell = typicalAt(summary, date, hour);
      const iso = when.toISOString();
      // The hour clocks skip in spring does not exist: it appears once.
      if (!cell || seen.has(iso)) return null;
      seen.add(iso);
      return {
        at: iso,
        tempC: cell.tempC,
        condition: cell.condition,
        intensity: cell.intensity,
        isDay: lightAt(new Date(when.getTime() + 30 * 60_000), at) === 'day',
        windMs: null,
        gustMs: null,
        precipMm: null,
        precipChance: Math.round(cell.wetShare * 100),
        source: 'typical',
      };
    }).filter((h): h is WeatherHour => h !== null);
  };

  const placeWeather = async (
    at: GeoPoint,
    timeZone: string,
    dates: string[],
    today: string,
  ): Promise<PlaceWeather> => {
    const sources = new Map(dates.map((d) => [d, weatherSourceFor(d, today)]));
    const recent = (d: string) => daysBetween(d, today) <= RECENT_DAYS;
    const needsForecast = dates.some(
      (d) => sources.get(d) === 'forecast' || (sources.get(d) === 'recorded' && recent(d)),
    );
    const archived = dates.filter((d) => sources.get(d) === 'recorded' && !recent(d));
    const needsTypical = dates.some((d) => sources.get(d) === 'typical');
    const noDays: Record<string, ProviderHour[]> = {};
    const [forecast, recorded, summary] = await Promise.all([
      needsForecast ? forecastDays(at, timeZone, today) : noDays,
      recordedDays(at, timeZone, archived),
      needsTypical ? typical(at, timeZone) : null,
    ]);
    const days: WeatherDay[] = dates.map((date) => {
      const source = sources.get(date)!;
      const sun = sunTimes(date, at);
      const hours =
        source === 'typical'
          ? typicalHours(summary, date, timeZone, at)
          : toHours(
              (recent(date) || source === 'forecast' ? forecast[date] : recorded[date]) ?? [],
              source,
              at,
            );
      return {
        date,
        sunrise: sun.sunrise?.toISOString() ?? null,
        sunset: sun.sunset?.toISOString() ?? null,
        hours,
      };
    });
    return { key: placeKey(at), place: at, days };
  };

  return placeWeather;
}

export function registerWeather(Parse: ParseSdk, deps: CloudDeps) {
  const placeWeather = weatherReader(Parse, deps);

  /** Days before and after the trip a window may reach. */
  const WINDOW_MARGIN_DAYS = 7;

  Parse.Cloud.define('tripWeather', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(tripWeatherInputSchema, request.params);
    const { trip } = await tripAccess(Parse, input.tripId, user);
    const timeZone = trip.get('timeZone') as string;
    const now = new Date();
    const today = utcToZonedDate(now, timeZone);
    if (!deps.config.WEATHER_URL && !deps.config.WEATHER_ARCHIVE_URL) {
      return { enabled: false, timeZone, today, places: [] };
    }

    // Around the trip only: any window used to be taken, and each new one in the
    // past costs a call per place to the weather archive, enough for one member
    // to use up the provider's quota (docs/plans/security-review-2.md, S43).
    const tripFrom = utcToZonedDate(trip.get('startDate') as Date, timeZone);
    const tripTo = utcToZonedDate(trip.get('endDate') as Date, timeZone);
    const earliest = addDays(tripFrom, -WINDOW_MARGIN_DAYS);
    const latest = addDays(tripTo, WINDOW_MARGIN_DAYS);
    const clamp = (date: string) => (date < earliest ? earliest : date > latest ? latest : date);
    const from = clamp(input.from ?? tripFrom);
    const lastDay = clamp(input.to ?? tripTo);
    const to = daysBetween(from, lastDay) > 30 ? addDays(from, 30) : lastDay;
    const dates = to >= from ? datesFrom(from, to) : [];

    // The steps the member may see (their own session: the ACL decides), and the destination.
    const steps = await new Parse.Query('Activity')
      .equalTo('trip', trip)
      .exists('location')
      .ascending('startAt')
      .select('location')
      .limit(500)
      .find({ sessionToken: user.getSessionToken() ?? '' });
    const places = new Map<string, GeoPoint>();
    const add = (geo: GeoPoint | undefined) => {
      if (!geo || places.size >= MAX_PLACES) return;
      const rounded = roundPlace(geo);
      places.set(placeKey(rounded), rounded);
    };
    add((trip.get('destination') as { geo?: GeoPoint } | undefined)?.geo);
    for (const step of steps) add((step.get('location') as { geo?: GeoPoint } | undefined)?.geo);

    return {
      enabled: true,
      timeZone,
      today,
      places: await Promise.all(
        [...places.values()].map((at) => placeWeather(at, timeZone, dates, today)),
      ),
    };
  });
}
