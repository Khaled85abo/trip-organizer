import { describe, expect, it, vi } from 'vitest';
import type { SceneState } from '@trip-organizer/shared';
import { heard, mixFor, placeOfArt } from './layers';

vi.mock('@/i18n/navigation', () => ({}));

const state = (over: Partial<SceneState> = {}): SceneState =>
  ({
    condition: 'clear',
    light: 'day',
    glow: false,
    season: 'summer',
    intensity: null,
    windMs: 3,
    tempC: 20,
    ...over,
  }) as SceneState;

describe('what a place sounds like', () => {
  it('follows the step’s look', () => {
    expect(placeOfArt('ferry')).toBe('water');
    expect(placeOfArt('hiking')).toBe('nature');
    expect(placeOfArt('museum')).toBe('town');
    expect(placeOfArt(null)).toBe('town');
  });

  it('follows the day: gulls and birds by day, crickets on a warm night', () => {
    expect(heard(mixFor('water', state()))).toEqual(['waves', 'gulls']);
    expect(heard(mixFor('nature', state()))).toEqual(['birds', 'leaves']);
    expect(heard(mixFor('water', state({ light: 'night' })))).toEqual(['waves', 'crickets']);
    expect(mixFor('nature', state({ light: 'night', tempC: 6 })).crickets).toBeUndefined();
    const dawn = mixFor('nature', state({ season: 'spring', glow: true })).birds!;
    expect(dawn).toBeGreaterThan(mixFor('nature', state({ season: 'autumn' })).birds!);
  });

  it('follows the weather: rain as hard as it falls, and nothing sings in it', () => {
    const rain = (intensity: SceneState['intensity']) =>
      mixFor('water', state({ condition: 'rain', intensity }));
    expect(rain('light').rain!).toBeLessThan(rain('heavy').rain!);
    expect(rain('light').gulls).toBeUndefined();
    expect(mixFor('town', state({ condition: 'thunderstorm' })).thunder).toBeTruthy();
    expect(mixFor('water', state({ condition: 'fog' })).horn).toBeTruthy();
    const breeze = mixFor('water', state({ windMs: 5 }));
    const gale = mixFor('water', state({ windMs: 16, condition: 'windy' }));
    expect(gale.waves!).toBeGreaterThan(breeze.waves!);
    expect(gale.wind!).toBeGreaterThan(0.7);
    expect(breeze.wind).toBeUndefined();
  });

  it('is hushed by snow', () => {
    const snow = state({ condition: 'snow', season: 'winter', tempC: -3 });
    expect(mixFor('town', snow).town!).toBeLessThan(mixFor('town', state()).town!);
    expect(heard(mixFor('nature', snow))).toEqual(['wind']);
  });

  it('is never silent, and never louder than its ceiling', () => {
    for (const place of ['water', 'nature', 'town'] as const)
      for (const condition of ['clear', 'fog', 'rain', 'snow', 'thunderstorm', 'windy'] as const)
        for (const light of ['day', 'night'] as const)
          for (const season of ['winter', 'spring', 'summer', 'autumn'] as const)
            for (const windMs of [0, 40]) {
              const levels = Object.values(
                mixFor(place, state({ condition, light, season, windMs })),
              );
              expect(levels.length).toBeGreaterThan(0);
              expect(Math.max(...levels)).toBeLessThanOrEqual(1);
              expect(Math.min(...levels)).toBeGreaterThan(0);
            }
  });
});
