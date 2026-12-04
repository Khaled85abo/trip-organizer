import { describe, expect, it } from 'vitest';
import {
  adjustLightnessForContrast,
  contrastRatio,
  hexToOklch,
  hueDistance,
  oklchToHex,
  parseHex,
  toHex,
} from './color';

describe('colour maths', () => {
  it('parses every hex form', () => {
    expect(parseHex('#fff')).toEqual({ r: 1, g: 1, b: 1, a: 1 });
    expect(parseHex('#00000080').a).toBeCloseTo(0.502, 2);
    expect(() => parseHex('rgb(0,0,0)')).toThrow();
  });

  it('matches the WCAG reference ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    // #767676 on white is the classic 4.54:1 grey.
    expect(contrastRatio('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
  });

  it('composites translucent backgrounds over their backdrop', () => {
    // 8 % white glass on near-black is still dark: white text keeps high contrast.
    expect(contrastRatio('#FFFFFF', '#FFFFFF14', '#0B1026')).toBeGreaterThan(14);
    // Without the backdrop the glass would sit on white and fail.
    expect(contrastRatio('#FFFFFF', '#FFFFFF14')).toBeLessThan(1.1);
  });

  it('round-trips through OKLCH', () => {
    for (const hex of ['#0E4C6E', '#E9573F', '#3CF2B5', '#FFFFFF', '#000000']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(toHex(parseHex(hex)));
    }
  });

  it('maps out-of-gamut colours by reducing chroma, not lightness', () => {
    const hex = oklchToHex({ l: 0.7, c: 0.5, h: 145 });
    expect(hexToOklch(hex).l).toBeCloseTo(0.7, 2);
  });

  it('fixes contrast by moving lightness only, keeping the hue', () => {
    const fixed = adjustLightnessForContrast('#E9573F', '#FFFFFF', 4.5);
    expect(contrastRatio(fixed, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(hueDistance(hexToOklch(fixed).h, hexToOklch('#E9573F').h)).toBeLessThan(3);
  });

  it('measures hue distance around the circle', () => {
    expect(hueDistance(350, 10)).toBe(20);
    expect(hueDistance(10, 350)).toBe(20);
  });
});
