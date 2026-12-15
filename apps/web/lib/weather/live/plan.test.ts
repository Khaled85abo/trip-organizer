import { describe, expect, it } from 'vitest';
import { seeded } from '@/lib/theme/ambient/engine';
import { LightningClock, liveTargets, plateGeometry, type LiveParams } from './plan';

const base: LiveParams = {
  condition: 'clear',
  light: 'day',
  season: 'summer',
  intensity: null,
  windMs: 3,
  leanDeg: 5,
  glow: false,
  plate: true,
  rtl: false,
};

describe('the live layer’s systems', () => {
  it('follow the plan’s 18 states', () => {
    expect(liveTargets(base)).toEqual({ glints: 1, leaves: 0.08 });
    expect(liveTargets({ ...base, light: 'night' })).toEqual({ stars: 1, shimmer: 1 });
    expect(liveTargets({ ...base, condition: 'cloudy', light: 'night' })).toEqual({ clouds: 1 });
    expect(liveTargets({ ...base, condition: 'fog', light: 'night' })).toEqual({
      fog: 1,
      halos: 1,
    });
    expect(liveTargets({ ...base, condition: 'snow', intensity: 'heavy' })).toEqual({
      snow: 1,
      frost: 1,
    });
    expect(liveTargets({ ...base, condition: 'thunderstorm' })).toMatchObject({
      rain: 1,
      lightning: 1,
    });
    expect(liveTargets({ ...base, condition: 'windy' })).toEqual({ leaves: 1 });
    expect(liveTargets({ ...base, condition: 'sleet', intensity: 'moderate' })).toMatchObject({
      sleet: 0.62,
    });
  });

  it('grade rain by intensity: drizzle is light', () => {
    const rain = (intensity: LiveParams['intensity']) =>
      liveTargets({ ...base, condition: 'rain', intensity }).rain;
    expect(rain('light')).toBeLessThan(rain('moderate')!);
    expect(rain('moderate')).toBeLessThan(rain('heavy')!);
  });

  it('leave out what belongs to the plate’s water when there is no plate', () => {
    expect(liveTargets({ ...base, plate: false })).toEqual({ leaves: 0.08 });
    expect(liveTargets({ ...base, condition: 'rain', intensity: 'heavy', plate: false })).toEqual({
      rain: 1,
    });
  });
});

describe('the plate on screen', () => {
  it('puts the water line at 27 % of the plate, which covers the screen from the top', () => {
    // A phone is about as tall as the plate: the plate fits.
    expect(plateGeometry(390, 844).water).toBeCloseTo(0.27 * 844, -1);
    // A wide screen shows the plate's top: the water line is far down the screen.
    const wide = plateGeometry(1280, 900);
    expect(wide.water).toBeCloseTo((0.27 * 2796 * 1280) / 1290, 0);
    expect(wide.waterEnd).toBe(900);
  });
});

describe('lightning', () => {
  it('flashes at most every 6–12 s, at most twice within any second', () => {
    const clock = new LightningClock(seeded(3));
    const starts: number[] = [];
    let previous = 0;
    for (let t = 0; t < 120_000; t += 16) {
      const value = clock.at(t);
      // A rise of more than a tenth counts as the start of a flash.
      if (value - previous > 0.1 && (starts.length === 0 || t - starts.at(-1)! > 100))
        starts.push(t);
      previous = value;
    }
    expect(starts.length).toBeGreaterThan(8);
    for (let i = 0; i < starts.length; i++) {
      const inSecond = starts.filter((s) => s >= starts[i]! && s < starts[i]! + 1000);
      expect(inSecond.length).toBeLessThanOrEqual(2);
    }
    const storms = starts.filter((s, i) => i === 0 || s - starts[i - 1]! > 1000);
    for (let i = 1; i < storms.length; i++) {
      expect(storms[i]! - storms[i - 1]!).toBeGreaterThanOrEqual(6000);
      expect(storms[i]! - storms[i - 1]!).toBeLessThanOrEqual(12_100);
    }
  });
});
