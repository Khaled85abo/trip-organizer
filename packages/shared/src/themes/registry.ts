import { archipelago } from './archipelago';
import { home } from './home';
import type { ThemeDefinition } from './types';
import { winterAurora } from './winter-aurora';

/** Every theme that ships in this build, Home included. */
export const themes = {
  home,
  archipelago,
  'winter-aurora': winterAurora,
} as const satisfies Record<string, ThemeDefinition>;

export type ThemeId = keyof typeof themes;

/** Themes an organizer can pick for a trip. Home is reserved for outside a trip. */
export const tripThemeIds = ['archipelago', 'winter-aurora'] as const satisfies readonly ThemeId[];
export type TripThemeId = (typeof tripThemeIds)[number];

/** The six launch themes. The rest arrive in Phase 3. */
export const launchCatalogue = [
  'midsommar-meadow',
  'archipelago',
  'autumn-forest',
  'winter-aurora',
  'fjall-ski',
  'desert-oasis',
] as const;

export const defaultThemeId: ThemeId = 'home';

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && Object.hasOwn(themes, value);
}

export function isTripThemeId(value: unknown): value is TripThemeId {
  return typeof value === 'string' && (tripThemeIds as readonly string[]).includes(value);
}

export function getTheme(id: string | null | undefined): ThemeDefinition {
  return isThemeId(id) ? themes[id] : themes[defaultThemeId];
}
