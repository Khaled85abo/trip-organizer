import {
  lightAt,
  plateFor,
  seasonAt,
  windLeanDeg,
  type GeoPoint,
  type SceneState,
} from '@trip-organizer/shared';

/** While the weather is not known: a calm sky for the season and the hour. */
export function calmState(at: Date, place: GeoPoint, timeZone: string): SceneState {
  const light = lightAt(at, place);
  const season = seasonAt(at, timeZone, place.lat);
  return {
    condition: 'partly-cloudy',
    light,
    season,
    intensity: null,
    glow: false,
    windMs: 3,
    leanDeg: windLeanDeg(3),
    tempC: 0,
    source: 'forecast',
    plate: plateFor({ condition: 'partly-cloudy', light, season }),
  };
}
