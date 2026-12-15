import type {
  Season,
  WeatherCondition,
  WeatherIntensity,
  WeatherLight,
} from '@trip-organizer/shared';

/**
 * What the live layer draws for a state (docs/plans/weather-scenes.md, 2.4
 * and 3.2), kept apart from the drawing so it can be tested: which systems
 * run and how strongly, where the plate's sky and water are on screen, and
 * when lightning may flash.
 */
export interface LiveParams {
  condition: WeatherCondition;
  light: WeatherLight;
  season: Season;
  intensity: WeatherIntensity | null;
  windMs: number;
  /** How far rain and snow lean, 0–35°. */
  leanDeg: number;
  glow: boolean;
  /** A painted plate is shown: effects tied to its water line (glints, rings, shimmer, halos) line up with it. */
  plate: boolean;
  /** Right to left: the wind blows from the branch's corner, the inline start. */
  rtl: boolean;
}

export const liveSystems = [
  'rain',
  'sleet',
  'snow',
  'frost',
  'leaves',
  'stars',
  'clouds',
  'fog',
  'glints',
  'rings',
  'shimmer',
  'halos',
  'lightning',
] as const;
export type LiveSystem = (typeof liveSystems)[number];

/** Particles at full strength and full quality (the engine scales them by its quality factor). */
export const fullCounts: Record<LiveSystem, number> = {
  rain: 220,
  sleet: 70,
  snow: 160,
  frost: 40,
  leaves: 36,
  stars: 90,
  clouds: 6,
  fog: 5,
  glints: 22,
  rings: 14,
  shimmer: 30,
  halos: 7,
  lightning: 1,
};

const strength = (intensity: WeatherIntensity | null) =>
  intensity === 'heavy' ? 1 : intensity === 'moderate' ? 0.62 : 0.32;

/** How strongly each system runs for a state, 0–1; systems left out are off. */
export function liveTargets(p: LiveParams): Partial<Record<LiveSystem, number>> {
  const night = p.light === 'night';
  const water = <T extends Partial<Record<LiveSystem, number>>>(t: T) => {
    if (p.plate) return t;
    const { glints: _g, rings: _r, shimmer: _s, halos: _h, ...rest } = t;
    return rest;
  };
  const amount = strength(p.intensity);
  switch (p.condition) {
    case 'clear':
      // By day the season's petals or leaves drift by now and then.
      return water(night ? { stars: 1, shimmer: 1 } : { glints: 1, leaves: 0.08 });
    case 'partly-cloudy':
      return water(
        night ? { stars: 0.7, clouds: 0.45, shimmer: 0.6 } : { clouds: 0.55, glints: 0.4 },
      );
    case 'cloudy':
      return { clouds: 1 };
    case 'fog':
      return water(night ? { fog: 1, halos: 1 } : { fog: 1 });
    case 'rain':
      return water({ rain: amount, rings: amount });
    case 'sleet':
      return water({ rain: amount * 0.6, sleet: amount, rings: amount * 0.5 });
    case 'snow':
      return { snow: amount, frost: 1 };
    case 'thunderstorm':
      return water({ rain: 1, rings: 1, clouds: 0.5, lightning: 1 });
    case 'windy':
      return night ? { leaves: 0.55, stars: 0.6 } : { leaves: 1 };
  }
}

/** The tall plate's proportions (plan 5.1): the plate covers the screen anchored to the top. */
export const PLATE_PROPORTIONS = {
  width: 1290,
  height: 2796,
  /** The calm sky ends where the skyline starts. */
  skyBottom: 0.15,
  /** The lamps along the quay. */
  skyline: 0.25,
  water: 0.27,
  waterEnd: 0.45,
} as const;

export interface PlateGeometry {
  skyBottom: number;
  skyline: number;
  water: number;
  waterEnd: number;
}

/** Where the plate's sky, skyline and water are on a canvas of this size (object-fit: cover, top). */
export function plateGeometry(width: number, height: number): PlateGeometry {
  const P = PLATE_PROPORTIONS;
  const plateHeight = P.height * Math.max(width / P.width, height / P.height);
  const at = (share: number) => Math.min(height, plateHeight * share);
  return {
    skyBottom: at(P.skyBottom),
    skyline: at(P.skyline),
    water: at(P.water),
    waterEnd: at(P.waterEnd),
  };
}

/**
 * When lightning flashes: a soft flash of the whole sky at most every 6–12 s,
 * sometimes with a weaker second flicker 180 ms later. Two changes within a
 * second at most, far under WCAG 2.3.1's three, and never under reduced
 * motion (the layer is still then).
 */
export class LightningClock {
  private next: number;
  private started = -Infinity;
  private double = false;

  constructor(
    private readonly random: () => number,
    start = 0,
  ) {
    this.next = start + 2500 + random() * 4000;
  }

  /** The flash's strength at `t` (ms), 0–1. */
  at(t: number): number {
    if (t >= this.next) {
      this.started = t;
      this.double = this.random() < 0.4;
      this.next = t + 6000 + this.random() * 6000;
    }
    const since = t - this.started;
    const pulse = (from: number, peak: number) => {
      const s = since - from;
      if (s < 0) return 0;
      if (s < 70) return (s / 70) * peak;
      return peak * Math.exp(-(s - 70) / 260);
    };
    const value = pulse(0, 1) + (this.double ? pulse(180, 0.55) : 0);
    return value < 0.01 ? 0 : Math.min(1, value);
  }
}
