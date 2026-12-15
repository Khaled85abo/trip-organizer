import { describe, expect, it } from 'vitest';
import { allSceneStates, parseWeatherOverride } from './override';

describe('the weather override', () => {
  it('reads a whole state from the address', () => {
    expect(
      parseWeatherOverride(
        new URLSearchParams(
          'weather=rain&light=night&season=autumn&temp=12&intensity=heavy&wind=20',
        ),
      ),
    ).toEqual({
      condition: 'rain',
      light: 'night',
      season: 'autumn',
      intensity: 'heavy',
      glow: false,
      windMs: 20,
      leanDeg: 35,
      tempC: 12,
      source: 'forecast',
      plate: 'cloudy-night',
    });
  });

  it('defaults to a mild summer day, and ignores what it does not know', () => {
    expect(parseWeatherOverride({ weather: 'clear', glow: '1' })).toMatchObject({
      light: 'day',
      season: 'summer',
      tempC: 16,
      intensity: null,
      glow: true,
      plate: 'clear-day-summer',
    });
    expect(
      parseWeatherOverride({ weather: 'snow', intensity: 'extreme', season: 'monsoon' }),
    ).toMatchObject({ intensity: 'moderate', season: 'summer' });
    expect(parseWeatherOverride({ weather: 'windy' })?.windMs).toBe(11);
    expect(parseWeatherOverride({ weather: 'hail' })).toBeNull();
    expect(parseWeatherOverride({})).toBeNull();
    expect(parseWeatherOverride({ weather: ['fog', 'rain'], temp: '-2' })).toMatchObject({
      condition: 'fog',
      tempC: -2,
    });
  });

  it('lists all 72 states for the gallery', () => {
    const states = allSceneStates();
    expect(states).toHaveLength(72);
    expect(new Set(states.map((s) => `${s.condition}-${s.light}-${s.season}`)).size).toBe(72);
  });
});
