import {
  plateFor,
  seasons,
  weatherConditions,
  weatherIntensities,
  windLeanDeg,
  type SceneState,
  type Season,
  type WeatherCondition,
  type WeatherIntensity,
} from '@trip-organizer/shared';

/**
 * A weather state from the address, for development and review
 * (docs/plans/weather-scenes.md, 4.3):
 * `?weather=rain&light=night&season=autumn&temp=12&intensity=heavy&wind=12&glow=1`.
 * Only `weather` is needed; the rest default to a mild summer day. Callers
 * use it in development only.
 */
export function parseWeatherOverride(
  params: URLSearchParams | Record<string, string | string[] | undefined>,
): SceneState | null {
  const get = (key: string) => {
    const value = params instanceof URLSearchParams ? params.get(key) : params[key];
    return (Array.isArray(value) ? value[0] : value) ?? null;
  };
  const condition = get('weather') as WeatherCondition | null;
  if (!condition || !weatherConditions.includes(condition)) return null;
  const light = get('light') === 'night' ? 'night' : 'day';
  const season = (seasons as readonly string[]).includes(get('season') ?? '')
    ? (get('season') as Season)
    : 'summer';
  const temp = Number(get('temp'));
  const wind = Number(get('wind'));
  const asked = get('intensity') as WeatherIntensity | null;
  const wet = ['rain', 'sleet', 'snow', 'thunderstorm'].includes(condition);
  const intensity = asked && weatherIntensities.includes(asked) ? asked : wet ? 'moderate' : null;
  const windMs =
    Number.isFinite(wind) && get('wind') !== null ? wind : condition === 'windy' ? 11 : 3;
  return {
    condition,
    light,
    season,
    intensity: wet ? intensity : null,
    glow: light === 'day' && get('glow') === '1',
    windMs,
    leanDeg: windLeanDeg(windMs),
    tempC: Number.isFinite(temp) && get('temp') !== null ? temp : 16,
    source: get('source') === 'typical' ? 'typical' : 'forecast',
    plate: plateFor({ condition, light, season }),
  };
}

/** Every state the scene can be in: 9 conditions × day and night × 4 seasons. */
export function allSceneStates(): SceneState[] {
  return seasons.flatMap((season) =>
    weatherConditions.flatMap((condition) =>
      (['day', 'night'] as const).map((light) =>
        parseWeatherOverride({
          weather: condition,
          light,
          season,
          temp: String(light === 'night' ? 8 : 16),
        })!,
      ),
    ),
  );
}
