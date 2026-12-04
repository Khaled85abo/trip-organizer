import { describe, expect, it } from 'vitest';
import { contrastRatio, hexToOklch, hueDistance } from '../color/color';
import { tripAccentTokens } from './accent';
import { resolvedColors } from './contrast';
import { themes } from './registry';

const photoColours = [
  '#F7E27A',
  '#808080',
  '#39FF14',
  '#0B1C3D',
  '#FF0000',
  '#000000',
  '#FFFFFF',
  '#3A7BD5',
];

describe.each(Object.values(themes).map((t) => [t.id, t] as const))(
  'cover accent in %s',
  (_id, theme) => {
    it.each(photoColours)('turns %s into an accent that passes in light and dark', (hex) => {
      const tokens = tripAccentTokens(theme, hex)!;
      for (const mode of ['light', 'dark'] as const) {
        const colors = resolvedColors(theme, mode);
        const { accent, onAccent } = tokens[mode];
        for (const bg of [colors.background, colors.surface, colors['surface-raised']]) {
          expect(contrastRatio(accent, bg), `${mode} accent on ${bg}`).toBeGreaterThanOrEqual(3);
        }
        expect(contrastRatio(onAccent, accent), `${mode} text on accent`).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    });
  },
);

describe('cover accent', () => {
  it('keeps the photo’s hue when it can', () => {
    const tokens = tripAccentTokens(themes.archipelago, '#3A7BD5')!;
    for (const mode of ['light', 'dark'] as const) {
      expect(hueDistance(hexToOklch(tokens[mode].accent).h, hexToOklch('#3A7BD5').h)).toBeLessThan(
        8,
      );
    }
  });

  it('ignores a missing or malformed colour', () => {
    expect(tripAccentTokens(themes.archipelago, undefined)).toBeNull();
    expect(tripAccentTokens(themes.archipelago, 'red')).toBeNull();
  });
});
