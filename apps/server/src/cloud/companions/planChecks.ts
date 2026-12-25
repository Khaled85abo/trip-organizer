import {
  countryOfTimeZone,
  dismissPlanCheckInputSchema,
  MAX_DISMISSED_CHECKS,
  tripHolidaysInputSchema,
  utcToZonedDate,
  type TripHoliday,
} from '@trip-organizer/shared';
import { assertWritable, master, organizerAccess, requireUser } from '../context';
import { parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * The plan checker's server half (docs/plans/day-companions.md, section 7):
 * the destination's public holidays, and the findings organizers dismissed.
 * The checks themselves run in the organizer's browser on the timeline.
 *
 * Holidays come from Nager.Date (free, no key), one call per country and
 * year, kept for 30 days and used past that if the provider fails. Only the
 * country (from the trip's time zone) and the year are sent.
 */
const DAY = 86_400_000;
const FRESH_MS = 30 * DAY;
const USER_AGENT = 'trip-organizer/1 (plan checker)';

interface NagerHoliday {
  date?: string;
  localName?: string;
  name?: string;
  global?: boolean;
}

export function registerPlanChecks(Parse: ParseSdk, deps: CloudDeps) {
  async function holidaysOf(country: string, year: number): Promise<TripHoliday[]> {
    const key = `${country}:${year}`;
    const cached = await new Parse.Query('HolidayCache').equalTo('key', key).first(master);
    const fetchedAt = cached?.get('fetchedAt') as Date | undefined;
    if (cached && fetchedAt && Date.now() - fetchedAt.getTime() < FRESH_MS)
      return cached.get('data') as TripHoliday[];
    try {
      const res = await deps.fetch(
        `${deps.config.HOLIDAYS_URL}/PublicHolidays/${year}/${country}`,
        {
          headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(10_000),
        },
      );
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

  Parse.Cloud.define('tripHolidays', async (request) => {
    const user = requireUser(Parse, request.user);
    const { tripId } = parseInput(tripHolidaysInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, tripId, user);
    const timeZone = trip.get('timeZone') as string;
    const country = countryOfTimeZone(timeZone);
    if (!deps.config.HOLIDAYS_URL || !country) return { enabled: false, country, holidays: [] };
    const first = utcToZonedDate(trip.get('startDate') as Date, timeZone);
    const last = utcToZonedDate(trip.get('endDate') as Date, timeZone);
    const years = [...new Set([Number(first.slice(0, 4)), Number(last.slice(0, 4))])];
    const all = (await Promise.all(years.map((y) => holidaysOf(country, y)))).flat();
    return {
      enabled: true,
      country,
      holidays: all.filter((h) => h.date >= first && h.date <= last),
    };
  });

  Parse.Cloud.define('dismissPlanCheck', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(dismissPlanCheckInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    const list = ((trip.get('planChecksDismissed') as string[] | undefined) ?? []).filter(
      (k) => k !== input.key,
    );
    list.push(input.key);
    trip.set('planChecksDismissed', list.slice(-MAX_DISMISSED_CHECKS));
    await trip.save(null, master);
    return { dismissed: true };
  });
}
