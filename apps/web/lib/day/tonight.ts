import { utcToZonedDate, utcToZonedTime, type GeoPoint } from '@trip-organizer/shared';
import { geoOf, transferOf } from '@/components/map/routes';
import { endOf, type Point } from '@/lib/trip/points';
import { addDays } from './brief';

/** The evening that is on or coming up: until 04:00 it is still yesterday's. */
export function eveningOf(now: Date, timeZone: string): { day: string; hour: number } {
  const today = utcToZonedDate(now, timeZone);
  const hour = Number(utcToZonedTime(now, timeZone).slice(0, 2));
  return hour < 4 ? { day: addDays(today, -1), hour: hour + 24 } : { day: today, hour };
}

/** Where the member is that night: where their last step so far ends, else the destination. */
export function placeTonight(
  points: Point[],
  destination: GeoPoint | null,
  day: string,
): GeoPoint | null {
  const steps = points
    .filter((p) => p.joined && p.day <= day && p.activity.status !== 'cancelled')
    .map((p) => p.activity)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))
    .reverse();
  for (const step of steps) {
    const at = transferOf(step)?.at(-1) ?? geoOf(step);
    if (at) return at;
  }
  return destination;
}

/** Whether the member is away that night: a trip's last evening is most often spent at home. */
export function awayAt(points: Point[], day: string, lastDay: string, at: string): boolean {
  if (day !== lastDay) return day < lastDay;
  return points.some((p) => p.joined && p.day === day && endOf(p.activity) > Date.parse(at));
}
