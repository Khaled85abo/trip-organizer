import { z } from 'zod';
import { objectIdSchema } from '../schemas/ids';

/**
 * Weather scenes on My Trip (docs/plans/weather-scenes.md). Each hour at a
 * place resolves to a condition, a light and a season; the scene behind the
 * Journey is one of twelve painted plates of the city, chosen from those three.
 */

/** The nine conditions (plan 2.1). */
export const weatherConditions = [
  'clear',
  'partly-cloudy',
  'cloudy',
  'fog',
  'rain',
  'sleet',
  'snow',
  'thunderstorm',
  'windy',
] as const;
export type WeatherCondition = (typeof weatherConditions)[number];

/** Day between sunrise and sunset at the place, night otherwise (plan 2.2). */
export const weatherLights = ['day', 'night'] as const;
export type WeatherLight = (typeof weatherLights)[number];

/** By the date in the trip's time zone, mirrored south of the equator (plan 2.3). */
export const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof seasons)[number];

/**
 * The twelve painted plates of a scene set (plan 5.1, tiers 1 and 2), in the
 * order organizers see them: days through the seasons, then rough weather,
 * then nights. Together they cover all 18 states in every season.
 */
export const scenePlates = [
  'bright-day-spring',
  'clear-day-summer',
  'bright-day-autumn',
  'clear-day-winter',
  'overcast-day-green',
  'rain-day-green',
  'snow-day-winter',
  'fog-day',
  'storm-day',
  'clear-night-green',
  'cloudy-night',
  'snow-night-winter',
] as const;
export type ScenePlate = (typeof scenePlates)[number];

export function isScenePlate(value: unknown): value is ScenePlate {
  return typeof value === 'string' && (scenePlates as readonly string[]).includes(value);
}

export interface WeatherState {
  condition: WeatherCondition;
  light: WeatherLight;
  season: Season;
}

const brightDay: Record<Season, ScenePlate> = {
  spring: 'bright-day-spring',
  summer: 'clear-day-summer',
  autumn: 'bright-day-autumn',
  winter: 'clear-day-winter',
};

/**
 * The plate a state shows (plan 5.3). Partly cloudy and windy share clear's
 * plate: their live layer (drifting clouds, blowing leaves) tells them apart.
 * Grey autumn and winter days, and clear autumn and winter nights, use the
 * nearest of the twelve.
 */
export function plateFor({ condition, light, season }: WeatherState): ScenePlate {
  if (light === 'night') {
    if (condition === 'snow' || season === 'winter') return 'snow-night-winter';
    if (condition === 'clear' || condition === 'partly-cloudy' || condition === 'windy') {
      return 'clear-night-green';
    }
    return 'cloudy-night';
  }
  switch (condition) {
    case 'clear':
    case 'partly-cloudy':
    case 'windy':
      return brightDay[season];
    case 'cloudy':
      if (season === 'autumn') return 'rain-day-green';
      if (season === 'winter') return 'snow-day-winter';
      return 'overcast-day-green';
    case 'rain':
    case 'sleet':
      return 'rain-day-green';
    case 'snow':
      return 'snow-day-winter';
    case 'fog':
      return 'fog-day';
    case 'thunderstorm':
      return 'storm-day';
  }
}

/**
 * Sets whose place is this close to a trip's destination are offered first
 * for it: the same city and its surroundings (Stockholm to Sandhamn is 45 km).
 */
export const SCENE_SET_NEAR_METERS = 60_000;

/** How a plate should be painted (plan 5.1): tall, for phones. Wider plates for desktop come later. */
export const SCENE_PLATE_SIZE = { width: 1290, height: 2796 } as const;

/** The scene sets an organizer can choose from for a trip, and the trip's own. */
export const sceneSetsInputSchema = z.strictObject({ tripId: objectIdSchema });

/** Start a set for the trip's destination (no `setId`), or rename one of yours. */
export const saveSceneSetInputSchema = z.strictObject({
  tripId: objectIdSchema,
  setId: objectIdSchema.optional(),
  name: z.string().trim().min(1).max(60),
});
export type SaveSceneSetInput = z.input<typeof saveSceneSetInputSchema>;

/** Put an uploaded painting in one of the twelve places of a set you made; `null` empties it. */
export const setScenePlateInputSchema = z.strictObject({
  tripId: objectIdSchema,
  setId: objectIdSchema,
  plate: z.enum(scenePlates),
  uploadId: objectIdSchema.nullable(),
});
export type SetScenePlateInput = z.input<typeof setScenePlateInputSchema>;

/** The set a trip's My Trip uses; `null`: none (the cover photo with the weather on top). */
export const setTripSceneSetInputSchema = z.strictObject({
  tripId: objectIdSchema,
  setId: objectIdSchema.nullable(),
});

export const deleteSceneSetInputSchema = z.strictObject({ setId: objectIdSchema });

/** One set as `sceneSets` lists it. */
export interface SceneSetSummary {
  id: string;
  name: string;
  /**
   * The destination it was painted for, the distance from the trip's and how
   * many trips use it: only for the caller's own sets and those near the trip.
   * Another organizer's far-away set told where their trip was going
   * (docs/plans/security-review-2.md, S44).
   */
  place: string | null;
  /** From the trip's destination, when both have a position. */
  distanceKm: number | null;
  /** Within `SCENE_SET_NEAR_METERS` of the trip's destination. */
  near: boolean;
  /** The plates painted so far. */
  plates: ScenePlate[];
  /** Made by the caller: only they change its plates, rename or delete it. */
  mine: boolean;
  /** How many trips use it (null: not the caller's, and not near). */
  trips: number | null;
}
