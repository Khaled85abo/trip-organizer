import type { WeatherCondition } from './scenes';

/**
 * From a provider's weather code to one of the nine conditions
 * (docs/plans/weather-scenes.md, 2.1). Open-Meteo reports WMO codes; an SMHI
 * adapter would map its symbols to the same conditions.
 */

/** Every threshold in one place, tested at its edges. */
export const WEATHER_THRESHOLDS = {
  /** Mean wind at 10 m from which a fair hour counts as windy (m/s). */
  windyMeanMs: 8,
  /** Gusts from which a fair hour counts as windy (m/s). */
  windyGustMs: 14,
  /** Wind at which rain and snow lean the most (m/s). */
  fullLeanMs: 20,
  /** The most rain and snow lean, in degrees from vertical. */
  maxLeanDeg: 35,
} as const;

/** Rain, sleet and snow: how dense the particles are and how long the streaks. */
export const weatherIntensities = ['light', 'moderate', 'heavy'] as const;
export type WeatherIntensity = (typeof weatherIntensities)[number];

/** What a WMO code says, before the wind is considered. */
interface CodeMeaning {
  condition: Exclude<WeatherCondition, 'windy'>;
  intensity?: WeatherIntensity;
}

const meanings = new Map<number, CodeMeaning>([
  [0, { condition: 'clear' }],
  [1, { condition: 'clear' }],
  [2, { condition: 'partly-cloudy' }],
  [3, { condition: 'cloudy' }],
  [45, { condition: 'fog' }],
  [48, { condition: 'fog' }],
  // Drizzle is light rain, whatever its own intensity.
  [51, { condition: 'rain', intensity: 'light' }],
  [53, { condition: 'rain', intensity: 'light' }],
  [55, { condition: 'rain', intensity: 'light' }],
  [61, { condition: 'rain', intensity: 'light' }],
  [63, { condition: 'rain', intensity: 'moderate' }],
  [65, { condition: 'rain', intensity: 'heavy' }],
  [80, { condition: 'rain', intensity: 'light' }],
  [81, { condition: 'rain', intensity: 'moderate' }],
  [82, { condition: 'rain', intensity: 'heavy' }],
  // Freezing drizzle and freezing rain look like sleet.
  [56, { condition: 'sleet', intensity: 'light' }],
  [57, { condition: 'sleet', intensity: 'moderate' }],
  [66, { condition: 'sleet', intensity: 'light' }],
  [67, { condition: 'sleet', intensity: 'heavy' }],
  [71, { condition: 'snow', intensity: 'light' }],
  [73, { condition: 'snow', intensity: 'moderate' }],
  [75, { condition: 'snow', intensity: 'heavy' }],
  // Snow grains.
  [77, { condition: 'snow', intensity: 'light' }],
  [85, { condition: 'snow', intensity: 'light' }],
  [86, { condition: 'snow', intensity: 'heavy' }],
  [95, { condition: 'thunderstorm', intensity: 'moderate' }],
  [96, { condition: 'thunderstorm', intensity: 'heavy' }],
  [99, { condition: 'thunderstorm', intensity: 'heavy' }],
]);

/** The WMO codes Open-Meteo uses, all of which map to a condition. */
export const wmoCodes = [...meanings.keys()];

export interface ResolvedCondition {
  condition: WeatherCondition;
  /** Rain, sleet, snow and thunderstorms only. */
  intensity: WeatherIntensity | null;
}

/**
 * The condition of an hour. Precipitation and fog win over wind; a fair or
 * cloudy hour with strong wind or gusts is windy. An unknown code counts as
 * cloudy, so a new code never breaks the scene.
 */
export function resolveCondition(hour: {
  code: number;
  windMs?: number | null;
  gustMs?: number | null;
}): ResolvedCondition {
  const meaning = meanings.get(hour.code) ?? { condition: 'cloudy' };
  const fair =
    meaning.condition === 'clear' ||
    meaning.condition === 'partly-cloudy' ||
    meaning.condition === 'cloudy';
  if (
    fair &&
    ((hour.windMs ?? 0) >= WEATHER_THRESHOLDS.windyMeanMs ||
      (hour.gustMs ?? 0) >= WEATHER_THRESHOLDS.windyGustMs)
  ) {
    return { condition: 'windy', intensity: null };
  }
  return { condition: meaning.condition, intensity: meaning.intensity ?? null };
}

/** How far rain and snow lean from vertical, by the wind (0–35°). */
export function windLeanDeg(windMs: number | null | undefined): number {
  const share = Math.min(1, Math.max(0, (windMs ?? 0) / WEATHER_THRESHOLDS.fullLeanMs));
  return Math.round(share * WEATHER_THRESHOLDS.maxLeanDeg);
}

/** Rain, sleet, snow and thunderstorms: the hours that count as wet. */
export function isWet(condition: WeatherCondition): boolean {
  return (
    condition === 'rain' ||
    condition === 'sleet' ||
    condition === 'snow' ||
    condition === 'thunderstorm'
  );
}
