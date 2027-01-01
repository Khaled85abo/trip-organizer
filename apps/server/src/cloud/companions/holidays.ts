import { countryOfTimeZone, utcToZonedDate, type TripHoliday } from '@trip-organizer/shared';
import { master, type ParseObject } from '../context';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * A destination's public holidays, for the plan checker and *Good to know*.
 * They come from Nager.Date (free, no key), one call per country and year,
 * kept for 30 days and used past that if the provider fails. Only the country
 * (from the trip's time zone) and the year are sent.
 */
const DAY = 86_400_000;
const FRESH_MS = 30 * DAY;
const USER_AGENT = 'trip-organizer/1 (public holidays)';

interface NagerHoliday {
  date?: string;
  localName?: string;
  name?: string;
  global?: boolean;
}

async function holidaysOf(
  Parse: ParseSdk,
  deps: CloudDeps,
  country: string,
  year: number,
): Promise<TripHoliday[]> {
  const key = `${country}:${year}`;
  const cached = await new Parse.Query('HolidayCache').equalTo('key', key).first(master);
  const fetchedAt = cached?.get('fetchedAt') as Date | undefined;
  if (cached && fetchedAt && Date.now() - fetchedAt.getTime() < FRESH_MS)
    return cached.get('data') as TripHoliday[];
  try {
    const res = await deps.fetch(`${deps.config.HOLIDAYS_URL}/PublicHolidays/${year}/${country}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    // 204/404: the provider does not know the country. Keep that too, so it is not asked again.
    const list = res.ok && res.status !== 204 ? ((await res.json()) as NagerHoliday[]) : [];
    if (!res.ok && res.status !== 404) throw new Error(`Holidays answered ${res.status}`);
    const data: TripHoliday[] = (Array.isArray(list) ? list : [])
      .filter(
        (h) =>
          typeof h.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.date) && h.global !== false,
      )
      .map((h) => ({
        date: h.date!,
        localName: String(h.localName ?? h.name ?? '').slice(0, 120),
        name: String(h.name ?? h.localName ?? '').slice(0, 120),
      }));
    const row = cached ?? new Parse.Object('HolidayCache');
    row.set({ key, data, fetchedAt: new Date(), purgeAt: new Date(Date.now() + 400 * DAY) });
    await row.save(null, master);
    return data;
  } catch (err) {
    deps.logger.warn({ err: (err as Error).message, key }, 'Holidays unavailable');
    return (cached?.get('data') as TripHoliday[] | undefined) ?? [];
  }
}

/** The holidays on the trip's own days; `enabled` false when nothing can be asked. */
export async function tripHolidays(
  Parse: ParseSdk,
  deps: CloudDeps,
  trip: ParseObject,
): Promise<{ enabled: boolean; country: string | null; holidays: TripHoliday[] }> {
  const timeZone = trip.get('timeZone') as string;
  const country = countryOfTimeZone(timeZone);
  if (!deps.config.HOLIDAYS_URL || !country) return { enabled: false, country, holidays: [] };
  const first = utcToZonedDate(trip.get('startDate') as Date, timeZone);
  const last = utcToZonedDate(trip.get('endDate') as Date, timeZone);
  const years = [...new Set([Number(first.slice(0, 4)), Number(last.slice(0, 4))])];
  const all = (await Promise.all(years.map((y) => holidaysOf(Parse, deps, country, y)))).flat();
  return { enabled: true, country, holidays: all.filter((h) => h.date >= first && h.date <= last) };
}
