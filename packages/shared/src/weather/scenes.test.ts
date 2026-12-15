import { describe, expect, it } from 'vitest';
import {
  plateFor,
  saveSceneSetInputSchema,
  scenePlates,
  seasons,
  setScenePlateInputSchema,
  setTripSceneSetInputSchema,
  weatherConditions,
  weatherLights,
  type ScenePlate,
  type WeatherState,
} from './scenes';

const allStates: WeatherState[] = weatherConditions.flatMap((condition) =>
  weatherLights.flatMap((light) => seasons.map((season) => ({ condition, light, season }))),
);

describe('scene plates', () => {
  it('are twelve, and every state in every season shows one of them', () => {
    expect(scenePlates).toHaveLength(12);
    expect(allStates).toHaveLength(9 * 2 * 4);
    for (const state of allStates) expect(scenePlates).toContain(plateFor(state));
  });

  it('each serve at least one state, so a complete set leaves nothing unused', () => {
    const used = new Set<ScenePlate>(allStates.map(plateFor));
    expect([...used].sort()).toEqual([...scenePlates].sort());
  });

  it('follow the season on fair days and share clear’s plate for partly cloudy and windy', () => {
    for (const condition of ['clear', 'partly-cloudy', 'windy'] as const) {
      expect(plateFor({ condition, light: 'day', season: 'spring' })).toBe('bright-day-spring');
      expect(plateFor({ condition, light: 'day', season: 'summer' })).toBe('clear-day-summer');
      expect(plateFor({ condition, light: 'day', season: 'autumn' })).toBe('bright-day-autumn');
      expect(plateFor({ condition, light: 'day', season: 'winter' })).toBe('clear-day-winter');
    }
  });

  it('give rough weather its own plate whatever the season', () => {
    for (const season of seasons) {
      expect(plateFor({ condition: 'rain', light: 'day', season })).toBe('rain-day-green');
      expect(plateFor({ condition: 'sleet', light: 'day', season })).toBe('rain-day-green');
      expect(plateFor({ condition: 'snow', light: 'day', season })).toBe('snow-day-winter');
      expect(plateFor({ condition: 'fog', light: 'day', season })).toBe('fog-day');
      expect(plateFor({ condition: 'thunderstorm', light: 'day', season })).toBe('storm-day');
      expect(plateFor({ condition: 'snow', light: 'night', season })).toBe('snow-night-winter');
    }
  });

  it('use the nearest plate for grey autumn and winter days', () => {
    expect(plateFor({ condition: 'cloudy', light: 'day', season: 'summer' })).toBe(
      'overcast-day-green',
    );
    expect(plateFor({ condition: 'cloudy', light: 'day', season: 'autumn' })).toBe(
      'rain-day-green',
    );
    expect(plateFor({ condition: 'cloudy', light: 'day', season: 'winter' })).toBe(
      'snow-day-winter',
    );
  });

  it('show stars on fair nights, a cloudy night otherwise, and snow on every winter night', () => {
    expect(plateFor({ condition: 'clear', light: 'night', season: 'autumn' })).toBe(
      'clear-night-green',
    );
    expect(plateFor({ condition: 'windy', light: 'night', season: 'summer' })).toBe(
      'clear-night-green',
    );
    expect(plateFor({ condition: 'rain', light: 'night', season: 'spring' })).toBe('cloudy-night');
    expect(plateFor({ condition: 'fog', light: 'night', season: 'autumn' })).toBe('cloudy-night');
    for (const condition of weatherConditions) {
      expect(plateFor({ condition, light: 'night', season: 'winter' })).toBe('snow-night-winter');
    }
  });
});

describe('scene set inputs', () => {
  it('name a set briefly and only accept the twelve plates', () => {
    expect(saveSceneSetInputSchema.parse({ tripId: 'abc', name: '  Stockholm ' }).name).toBe(
      'Stockholm',
    );
    expect(saveSceneSetInputSchema.safeParse({ tripId: 'abc', name: ' ' }).success).toBe(false);
    expect(saveSceneSetInputSchema.safeParse({ tripId: 'abc', name: 'x'.repeat(61) }).success).toBe(
      false,
    );
    const plate = { tripId: 'abc', setId: 'def', uploadId: 'ghi' };
    expect(setScenePlateInputSchema.safeParse({ ...plate, plate: 'fog-day' }).success).toBe(true);
    expect(setScenePlateInputSchema.safeParse({ ...plate, plate: 'fog-night' }).success).toBe(
      false,
    );
    expect(
      setScenePlateInputSchema.safeParse({ ...plate, plate: 'fog-day', uploadId: null }).success,
    ).toBe(true);
    expect(setTripSceneSetInputSchema.safeParse({ tripId: 'abc', setId: null }).success).toBe(true);
  });
});
