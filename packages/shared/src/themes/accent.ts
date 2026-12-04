import { adjustLightnessForContrast, contrastRatio, isHexColor } from '../color/color';
import { resolvedColors } from './contrast';
import type { HexColor, Mode, ThemeDefinition } from './types';

/**
 * A trip's own accent, taken from its cover photo
 * (docs/05-design-system.md#per-trip-personalization). The photo's colour
 * keeps its hue; only its OKLCH lightness moves, per mode, until it passes the
 * same rules every theme's accent must pass: 3:1 against the background and
 * surfaces (a UI colour), and 4.5:1 for the text on it.
 */
export interface AccentTokens {
  accent: HexColor;
  onAccent: HexColor;
}

const LIGHT_TEXT = '#FFFFFF';
const DARK_TEXT = '#141414';
const UI_MIN = 3;
const TEXT_MIN = 4.5;

function passes(accent: string, onAccent: string, backdrops: string[]): boolean {
  return (
    backdrops.every((bg) => contrastRatio(accent, bg) >= UI_MIN) &&
    contrastRatio(onAccent, accent) >= TEXT_MIN
  );
}

function bestText(accent: string): string {
  return contrastRatio(LIGHT_TEXT, accent) >= contrastRatio(DARK_TEXT, accent)
    ? LIGHT_TEXT
    : DARK_TEXT;
}

export function accentForMode(theme: ThemeDefinition, mode: Mode, hex: string): AccentTokens {
  const colors = resolvedColors(theme, mode);
  const backdrops = [colors.background, colors.surface, colors['surface-raised']];
  let accent = hex.slice(0, 7).toUpperCase();
  // Light pages push the accent darker and white text fits; dark pages the reverse.
  for (let i = 0; i < 4; i++) {
    for (const bg of backdrops) accent = adjustLightnessForContrast(accent, bg, UI_MIN + 0.05);
    const onAccent = bestText(accent);
    if (passes(accent, onAccent, backdrops)) {
      return { accent: accent as HexColor, onAccent: onAccent as HexColor };
    }
    accent = adjustLightnessForContrast(accent, onAccent, TEXT_MIN + 0.05);
  }
  // A colour that cannot satisfy both sides keeps the theme's own accent.
  return {
    accent: theme[mode].colors.accent,
    onAccent: theme[mode].colors['on-accent'],
  };
}

/** Accent tokens for both modes, or null for a missing or malformed colour. */
export function tripAccentTokens(
  theme: ThemeDefinition,
  hex: string | null | undefined,
): Record<Mode, AccentTokens> | null {
  if (!hex || !isHexColor(hex)) return null;
  return { light: accentForMode(theme, 'light', hex), dark: accentForMode(theme, 'dark', hex) };
}
