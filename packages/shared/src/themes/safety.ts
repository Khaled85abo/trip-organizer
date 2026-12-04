import { adjustLightnessForContrast, composite, oklchToHex, parseHex, toHex } from '../color/color';
import type { HexColor, Mode, ModeTokens } from './types';

/**
 * Safety tokens are NOT themeable (docs/05-design-system.md#token-architecture).
 * Every theme gets the same hue family for each allergy severity; only the
 * lightness is derived from the theme's surface so contrast holds. Severity is
 * never shown by colour alone: components pair these with an icon and a label.
 */
export const safetyHues = {
  /** Severe allergy: red. */
  severe: 27,
  /** Allergy: orange. */
  allergy: 50,
  /** Intolerance or preference: amber-olive. */
  intolerance: 90,
} as const;

export const safetyTokenNames = [
  'allergen-severe',
  'on-allergen-severe',
  'allergen-allergy',
  'allergen-allergy-soft',
  'allergen-intolerance',
  'allergen-intolerance-soft',
] as const;

export type SafetyTokenName = (typeof safetyTokenNames)[number];
export type SafetyTokens = Record<SafetyTokenName, HexColor>;

const WHITE = '#FFFFFF';

/** The opaque colour a surface token actually shows, given the page background. */
export function effectiveSurface(tokens: ModeTokens): string {
  return toHex(composite(parseHex(tokens.colors.surface), parseHex(tokens.colors.background)));
}

export function deriveSafetyTokens(tokens: ModeTokens, mode: Mode): SafetyTokens {
  const surface = effectiveSurface(tokens);

  // Severe: a filled red badge with white text. White on it needs 4.5:1.
  const severe = adjustLightnessForContrast(
    oklchToHex({ l: 0.56, c: 0.21, h: safetyHues.severe }),
    WHITE,
    4.5,
    { direction: 'darker' },
  );

  const soft = (hue: number) =>
    oklchToHex(mode === 'light' ? { l: 0.95, c: 0.045, h: hue } : { l: 0.3, c: 0.07, h: hue });

  const foreground = (hue: number, softBg: string) => {
    const base = oklchToHex({ l: mode === 'light' ? 0.5 : 0.82, c: 0.15, h: hue });
    // Must read on its own soft chip and on the plain surface.
    const onSoft = adjustLightnessForContrast(base, softBg, 4.5);
    return adjustLightnessForContrast(onSoft, surface, 4.5);
  };

  const allergySoft = soft(safetyHues.allergy);
  const intoleranceSoft = soft(safetyHues.intolerance);

  return {
    'allergen-severe': severe as HexColor,
    'on-allergen-severe': WHITE,
    'allergen-allergy': foreground(safetyHues.allergy, allergySoft) as HexColor,
    'allergen-allergy-soft': allergySoft as HexColor,
    'allergen-intolerance': foreground(safetyHues.intolerance, intoleranceSoft) as HexColor,
    'allergen-intolerance-soft': intoleranceSoft as HexColor,
  };
}
