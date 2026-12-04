import type { SpringPersonality } from './types';

export interface SpringPreset {
  stiffness: number;
  damping: number;
  mass: number;
}

/** Starting values from docs/05-design-system.md#spring-presets-starting-values. */
export const springPresets: Record<SpringPersonality, SpringPreset> = {
  bouncy: { stiffness: 380, damping: 18, mass: 1 },
  floaty: { stiffness: 160, damping: 20, mass: 1 },
  gentle: { stiffness: 200, damping: 26, mass: 1 },
  silky: { stiffness: 120, damping: 22, mass: 1.2 },
  crisp: { stiffness: 500, damping: 32, mass: 1 },
  graceful: { stiffness: 180, damping: 24, mass: 1 },
};

/** UI transition durations. Celebrations may run longer but never block input. */
export const durations = {
  fast: 150,
  base: 250,
  slow: 400,
  celebration: 1200,
} as const;
