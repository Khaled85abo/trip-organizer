import {
  hourAt,
  placeKey,
  sceneStateFor,
  utcToZonedDate,
  weatherMoment,
  weatherPlace,
  type GeoPoint,
  type PlaceWeather,
  type SceneState,
  type WeatherDay,
  type WeatherHour,
} from '@trip-organizer/shared';

/** What `tripWeather` answers. */
export interface TripWeatherAnswer {
  enabled: boolean;
  timeZone: string;
  today: string;
  places: PlaceWeather[];
}

/** A step as the weather needs it. */
export interface WeatherStep {
  startAt: string;
  endAt: string | null;
  allDay?: boolean;
  geo?: GeoPoint | null;
}

export interface StepWeather {
  state: SceneState;
  hour: WeatherHour;
  day: WeatherDay;
  /** The step's moment: its start, or now while it is happening. */
  at: Date;
  place: GeoPoint;
}

/**
 * The weather for a step (docs/plans/weather-scenes.md, 2.5): at its place
 * (else the trip's destination), at its start (now while it is happening),
 * from the answer's day and hour. Null when there is no place, no answer for
 * that day yet, or weather is off.
 */
export function stepWeather(
  answer: TripWeatherAnswer | undefined,
  step: WeatherStep,
  destinationGeo: GeoPoint | null,
  timeZone: string,
  now: Date,
): StepWeather | null {
  const place = weatherPlace(step.geo, destinationGeo);
  if (!answer?.enabled || !place) return null;
  const weather = answer.places.find((p) => p.key === placeKey(place));
  if (!weather) return null;
  const at = weatherMoment(step, timeZone, now);
  const day = weather.days.find((d) => d.date === utcToZonedDate(at, timeZone));
  const hour = day ? hourAt(day.hours, at) : null;
  if (!day || !hour) return null;
  return {
    state: sceneStateFor({ hour, day, at, timeZone, lat: place.lat }),
    hour,
    day,
    at,
    place,
  };
}
