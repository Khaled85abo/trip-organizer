import { windLeanDeg, type WeatherIntensity } from './conditions';
import { seasonAt, type WeatherDay, type WeatherHour, type WeatherSource } from './moment';
import { plateFor, type ScenePlate, type WeatherState } from './scenes';
import { isGlowing } from './sun';

/**
 * What the scene behind My Trip shows for a step (docs/plans/weather-scenes.md,
 * 2.4): one of the 18 states, dressed by the season, plus what the live layer
 * needs (intensity, wind, warm light) and the badge (temperature, source).
 */
export interface SceneState extends WeatherState {
  intensity: WeatherIntensity | null;
  /** The first hour after sunrise or the last before sunset. */
  glow: boolean;
  windMs: number;
  /** How far rain and snow lean, 0–35°. */
  leanDeg: number;
  tempC: number;
  source: WeatherSource;
  plate: ScenePlate;
}

export function sceneStateFor(input: {
  hour: WeatherHour;
  day: Pick<WeatherDay, 'sunrise' | 'sunset'>;
  /** The step's moment (`weatherMoment`). */
  at: Date;
  timeZone: string;
  /** The place's latitude: the seasons turn south of the equator. */
  lat: number;
}): SceneState {
  const { hour, day, at } = input;
  // To the minute where the day's sunrise and sunset are known: a 14:50 step
  // in Stockholm in December is already night, though its hour began in daylight.
  const t = at.getTime();
  const light =
    day.sunrise && day.sunset
      ? t >= Date.parse(day.sunrise) && t < Date.parse(day.sunset)
        ? 'day'
        : 'night'
      : hour.isDay
        ? 'day'
        : 'night';
  const season = seasonAt(at, input.timeZone, input.lat);
  const state: WeatherState = { condition: hour.condition, light, season };
  return {
    ...state,
    intensity: hour.intensity,
    glow: light === 'day' && isGlowing(at, day),
    windMs: hour.windMs ?? 0,
    leanDeg: windLeanDeg(hour.windMs),
    tempC: hour.tempC,
    source: hour.source,
    plate: plateFor(state),
  };
}

/** Two states look the same when the plate and the live layer would not change. */
export function sameScene(a: SceneState | null, b: SceneState | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.condition === b.condition &&
    a.light === b.light &&
    a.season === b.season &&
    a.intensity === b.intensity &&
    a.glow === b.glow
  );
}
