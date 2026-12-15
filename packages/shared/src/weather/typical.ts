import { isWet, resolveCondition, type WeatherIntensity } from './conditions';
import type { WeatherCondition } from './scenes';

/**
 * Typical weather beyond the forecast (docs/plans/weather-scenes.md, 4.1):
 * ten years of a place's hourly records summarised per week of the year and
 * hour of the day. Always shown as typical ("≈"), never as a forecast.
 */

export interface TypicalCell {
  /** Median temperature, rounded to a tenth. */
  tempC: number;
  /** The most frequent kind of weather in that week and hour. */
  condition: WeatherCondition;
  intensity: WeatherIntensity | null;
  /** Share of wet hours (rain, sleet, snow, thunder), 0–1. */
  wetShare: number;
}

/** `weeks[week][hour]`: 53 weeks of 24 hours; empty where the records had nothing. */
export interface TypicalSummary {
  weeks: (TypicalCell | null)[][];
  /** The years the summary was made from. */
  years: number;
}

/** One archived hour: local time (`YYYY-MM-DDTHH:mm`) as the provider gives it in the trip's zone. */
export interface ArchivedHour {
  time: string;
  tempC: number | null;
  code: number | null;
}

/** Week of the year, 0–52: days 1–7 are week 0; the last day or two join week 52. */
export function weekOfYear(isoDate: string): number {
  const date = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  const yearStart = Date.parse(`${isoDate.slice(0, 4)}-01-01T00:00:00Z`);
  return Math.min(52, Math.floor((date - yearStart) / (7 * 86_400_000)));
}

/**
 * Weather in families: the most frequent family wins, then its most
 * frequent condition. Fair hours split between clear and partly cloudy would
 * otherwise lose to a steady grey.
 */
const family = (c: WeatherCondition) =>
  c === 'clear' || c === 'partly-cloudy'
    ? 'fair'
    : c === 'rain' || c === 'sleet' || c === 'thunderstorm'
      ? 'wet'
      : c;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function mostFrequent<T extends string>(items: T[]): T {
  const counts = new Map<T, number>();
  let best = items[0]!;
  for (const item of items) {
    const n = (counts.get(item) ?? 0) + 1;
    counts.set(item, n);
    if (n > (counts.get(best) ?? 0)) best = item;
  }
  return best;
}

export function summariseTypical(hours: ArchivedHour[], years: number): TypicalSummary {
  const buckets: { temps: number[]; conditions: WeatherCondition[] }[][] = Array.from(
    { length: 53 },
    () => Array.from({ length: 24 }, () => ({ temps: [], conditions: [] })),
  );
  for (const h of hours) {
    if (h.tempC === null || h.code === null) continue;
    const bucket = buckets[weekOfYear(h.time)]![Number(h.time.slice(11, 13))];
    if (!bucket) continue;
    bucket.temps.push(h.tempC);
    // Wind is left out: a typical hour is never "windy".
    bucket.conditions.push(resolveCondition({ code: h.code }).condition);
  }
  return {
    years,
    weeks: buckets.map((week) =>
      week.map(({ temps, conditions }) => {
        if (!temps.length) return null;
        const winning = mostFrequent(conditions.map(family));
        const condition = mostFrequent(conditions.filter((c) => family(c) === winning));
        return {
          tempC: Math.round(median(temps) * 10) / 10,
          condition,
          intensity: isWet(condition) ? 'light' : null,
          wetShare: Math.round((conditions.filter(isWet).length / conditions.length) * 100) / 100,
        };
      }),
    ),
  };
}

/** The typical cell for a local date and hour, borrowing from the next weeks if that one is empty. */
export function typicalAt(
  summary: TypicalSummary,
  isoDate: string,
  hour: number,
): TypicalCell | null {
  const week = weekOfYear(isoDate);
  for (const offset of [0, -1, 1, -2, 2]) {
    const cell = summary.weeks[(week + offset + 53) % 53]?.[hour];
    if (cell) return cell;
  }
  return null;
}
