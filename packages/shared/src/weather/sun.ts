import type { GeoPoint } from '../schemas/geo';
import type { WeatherLight } from './scenes';

/**
 * Where the sun is (docs/plans/weather-scenes.md, 2.2): day between sunrise
 * and sunset, night otherwise. The provider says so for forecast and recorded
 * hours; typical weather beyond the forecast needs it computed. NOAA's solar
 * position equations, good to about a minute away from the poles. Near the
 * poles, where the sun may not rise or set, the sun's elevation decides.
 */

const rad = Math.PI / 180;
const deg = 180 / Math.PI;
/** Sunrise and sunset: the sun's upper edge on the horizon, with refraction. */
const HORIZON_DEG = -0.833;
/** The warm light after sunrise and before sunset (the mock-up's golden sunny panel). */
export const GLOW_MINUTES = 60;

interface SunAngles {
  /** Declination, degrees. */
  declination: number;
  /** Equation of time, minutes. */
  equationOfTime: number;
}

function sunAngles(ms: number): SunAngles {
  const t = (ms / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const l0 = (((280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360) + 360) % 360;
  const m = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m * rad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m * rad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m * rad) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const declination = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad)) * deg;
  const y = Math.tan((eps / 2) * rad) ** 2;
  const equationOfTime =
    4 *
    deg *
    (y * Math.sin(2 * l0 * rad) -
      2 * e * Math.sin(m * rad) +
      4 * e * y * Math.sin(m * rad) * Math.cos(2 * l0 * rad) -
      0.5 * y * y * Math.sin(4 * l0 * rad) -
      1.25 * e * e * Math.sin(2 * m * rad));
  return { declination, equationOfTime };
}

/** The sun's elevation above the horizon, in degrees, at a moment and place. */
export function sunElevation(at: Date, place: GeoPoint): number {
  const ms = at.getTime();
  const { declination, equationOfTime } = sunAngles(ms);
  const minutesUtc = (((ms % 86_400_000) + 86_400_000) % 86_400_000) / 60_000;
  const trueSolarMinutes = minutesUtc + equationOfTime + 4 * place.lng;
  const hourAngle = trueSolarMinutes / 4 - 180;
  const cosZenith =
    Math.sin(place.lat * rad) * Math.sin(declination * rad) +
    Math.cos(place.lat * rad) * Math.cos(declination * rad) * Math.cos(hourAngle * rad);
  return 90 - Math.acos(Math.min(1, Math.max(-1, cosZenith))) * deg;
}

export interface SunTimes {
  sunrise: Date | null;
  sunset: Date | null;
  /** `day`: the sun does not set (midnight sun); `night`: it does not rise (polar night). */
  polar: 'day' | 'night' | null;
}

/** Sunrise and sunset on a calendar day (`YYYY-MM-DD`, the place's own date). */
export function sunTimes(isoDate: string, place: GeoPoint): SunTimes {
  const midnightUtc = Date.parse(`${isoDate}T00:00:00Z`);
  // The sun's angles at about the place's noon that day.
  const approxNoon = midnightUtc + (720 - 4 * place.lng) * 60_000;
  const { declination, equationOfTime } = sunAngles(approxNoon);
  const noonMinutes = 720 - 4 * place.lng - equationOfTime;
  const cosHourAngle =
    Math.cos((90 - HORIZON_DEG) * rad) / (Math.cos(place.lat * rad) * Math.cos(declination * rad)) -
    Math.tan(place.lat * rad) * Math.tan(declination * rad);
  if (cosHourAngle > 1) return { sunrise: null, sunset: null, polar: 'night' };
  if (cosHourAngle < -1) return { sunrise: null, sunset: null, polar: 'day' };
  const halfDayMinutes = 4 * Math.acos(cosHourAngle) * deg;
  return {
    sunrise: new Date(midnightUtc + (noonMinutes - halfDayMinutes) * 60_000),
    sunset: new Date(midnightUtc + (noonMinutes + halfDayMinutes) * 60_000),
    polar: null,
  };
}

/** Day or night at a moment and place, by the sun's elevation (works at the poles too). */
export function lightAt(at: Date, place: GeoPoint): WeatherLight {
  return sunElevation(at, place) > HORIZON_DEG ? 'day' : 'night';
}

/**
 * The warm light of the first hour after sunrise and the last before sunset.
 * Takes the day's sunrise and sunset as the provider gave them or `sunTimes`
 * computed them; no glow where the sun does not rise or set.
 */
export function isGlowing(
  at: Date,
  sun: { sunrise: Date | string | null; sunset: Date | string | null },
): boolean {
  if (!sun.sunrise || !sun.sunset) return false;
  const t = at.getTime();
  const rise = new Date(sun.sunrise).getTime();
  const set = new Date(sun.sunset).getTime();
  const window = GLOW_MINUTES * 60_000;
  return (t >= rise && t < rise + window) || (t > set - window && t <= set);
}
