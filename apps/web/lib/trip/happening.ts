import { utcToZonedDate } from '@trip-organizer/shared';

export interface TripDates {
  id: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  status: string;
}

/**
 * The trip a member is on today, if any: today (in the trip's own time zone)
 * falls within its days. With several, the one that started last. The app
 * opens straight into it, on the current step, instead of the trip list.
 */
export function happeningTrip<T extends TripDates>(trips: T[], now: Date = new Date()): T | null {
  const today = (t: T) => utcToZonedDate(now, t.timeZone);
  const day = (iso: string, t: T) => utcToZonedDate(new Date(iso), t.timeZone);
  const on = trips.filter(
    (t) =>
      t.status !== 'archived' &&
      t.status !== 'draft' &&
      day(t.startDate, t) <= today(t) &&
      today(t) <= day(t.endDate, t),
  );
  return on.sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;
}
