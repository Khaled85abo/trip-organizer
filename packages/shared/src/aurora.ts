import type { GeoPoint } from './schemas/geo';
import type { WeatherCondition } from './weather/scenes';
import type { WeatherHour } from './weather/moment';
import { hourAt } from './weather/moment';
import { sunElevation } from './weather/sun';

/**
 * Northern lights tonight (docs/plans/close-at-hand.md, section 7), worked out
 * on the phone from three things the app can know: how far from the pole the
 * lights are forecast to reach (the planetary K index), how dark it gets where
 * the group is, and the clouds.
 */

/** Three hours of the planetary K index, 0–9. */
export interface KpSlot {
  /** The three hours' start, ISO (UTC). */
  at: string;
  kp: number;
}
export interface AuroraForecast {
  slots: KpSlot[];
}
const SLOT_MS = 3 * 3_600_000;

const rad = Math.PI / 180;
/** The geomagnetic pole in the north; the one in the south is its opposite. */
const POLE: GeoPoint = { lat: 80.7, lng: -72.7 };

/** How far a place is from the magnetic equator, in degrees; negative in the south. */
export function magneticLatitude(place: GeoPoint): number {
  const sin =
    Math.sin(place.lat * rad) * Math.sin(POLE.lat * rad) +
    Math.cos(place.lat * rad) * Math.cos(POLE.lat * rad) * Math.cos((place.lng - POLE.lng) * rad);
  return Math.asin(Math.min(1, Math.max(-1, sin))) / rad;
}

/** The magnetic latitude the lights reach down to overhead, by the K index. */
const reach = (kp: number) => 66.5 - 2 * kp;
/** This much further from the pole they stand low above the horizon. */
const LOW_DEG = 2;
/** Even the strongest storm is not seen closer to the equator than this. */
const FARTHEST = reach(9) - LOW_DEG;

/** Darker than this, faint light in the sky shows. */
const DARK_DEG = -8;
const HOUR = 3_600_000;
const HALF_HOUR = HOUR / 2;
const DAY = 86_400_000;

/**
 * The dark half hours of tonight, from four hours before the sun is lowest to
 * two hours after it, when the lights are most often seen; none that is over.
 */
function darkTimes(place: GeoPoint, now: Date): number[] {
  // The next solar midnight whose hours are not over.
  let midnight = Math.floor(now.getTime() / DAY) * DAY - DAY - place.lng * 4 * 60_000;
  while (midnight + 2 * HOUR <= now.getTime()) midnight += DAY;
  const begin = Math.round((midnight - 4 * HOUR) / HALF_HOUR) * HALF_HOUR;
  const dark = (at: number) => sunElevation(new Date(at), place) < DARK_DEG;
  return Array.from({ length: 12 }, (_, i) => begin + i * HALF_HOUR).filter(
    (at) => at + HALF_HOUR > now.getTime() && dark(at) && dark(at + HALF_HOUR),
  );
}

/** Whether it is worth asking for the forecast at all: far enough from the equator, and dark tonight. */
export const auroraPossible = (place: GeoPoint, now: Date) =>
  Math.abs(magneticLatitude(place)) >= FARTHEST && darkTimes(place, now).length > 0;

type Sky = 'open' | 'clouds' | 'unknown';
function skyOf(hour: WeatherHour | null, at: number): Sky {
  // Typical weather says nothing about tonight, nor does an hour long gone.
  if (!hour || hour.source === 'typical' || at - Date.parse(hour.at) >= 2 * HOUR) return 'unknown';
  const open: WeatherCondition[] = ['clear', 'partly-cloudy', 'windy'];
  return open.includes(hour.condition) ? 'open' : 'clouds';
}

export interface AuroraTonight {
  chance: 'good' | 'some';
  from: string;
  to: string;
  /** What stands in the way of a good chance; null when nothing does. */
  but: 'clouds' | 'unknown' | 'low' | null;
  /** The strongest K index forecast in these hours. */
  kp: number;
  /** Which way to look, and what the lights are called there. */
  pole: 'north' | 'south';
}

/**
 * Tonight's chance and its hours. Null when there is none, or when nobody
 * knows.
 */
export function auroraTonight({
  place,
  slots,
  hours,
  now,
}: {
  place: GeoPoint;
  slots: KpSlot[];
  /** The weather's hours at the place, in order. */
  hours: WeatherHour[];
  now: Date;
}): AuroraTonight | null {
  const magnetic = magneticLatitude(place);
  interface Run {
    rank: number;
    but: AuroraTonight['but'];
    from: number;
    to: number;
    kp: number;
  }
  let best: Run | null = null;
  let run: Run | null = null;
  for (const at of darkTimes(place, now)) {
    const slot = slots.find((s) => {
      const start = Date.parse(s.at);
      return start <= at && at < start + SLOT_MS;
    });
    const margin = slot ? Math.abs(magnetic) - reach(slot.kp) : -Infinity;
    const sky = skyOf(hourAt(hours, new Date(at)), at);
    const but: AuroraTonight['but'] =
      margin >= 0 ? (sky === 'open' ? null : sky) : sky === 'open' ? 'low' : null;
    // Overhead in an open sky; overhead behind clouds, or low in an open sky; else nothing to see.
    const rank =
      margin >= 0 ? (sky === 'open' ? 2 : 1) : margin >= -LOW_DEG && sky === 'open' ? 1 : 0;
    if (!rank) {
      run = null;
      continue;
    }
    if (run && run.to === at && run.rank === rank && run.but === but) {
      run.to = at + HALF_HOUR;
      run.kp = Math.max(run.kp, slot!.kp);
    } else run = { rank, but, from: at, to: at + HALF_HOUR, kp: slot!.kp };
    if (
      !best ||
      run.rank > best.rank ||
      (run.rank === best.rank && run.to - run.from > best.to - best.from)
    )
      best = run;
  }
  if (!best) return null;
  return {
    chance: best.rank === 2 ? 'good' : 'some',
    from: new Date(best.from).toISOString(),
    to: new Date(best.to).toISOString(),
    but: best.but,
    kp: best.kp,
    pole: magnetic >= 0 ? 'north' : 'south',
  };
}
