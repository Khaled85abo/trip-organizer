import { describe, expect, it } from 'vitest';
import { hexToOklch, hueDistance } from '../color/color';
import {
  brandDeclarations,
  brandPalette,
  brandRadius,
  motionDurations,
  SPACING_STEP_PX,
} from './brand';
import { generateThemeCss } from './css';
import { home } from './home';
import { themes } from './registry';

/** The visual direction guide (design/travel_app_visual_direction_and_icon_design_guide.pdf). */
describe('brand foundations', () => {
  it("keeps the guide's palette", () => {
    expect(Object.fromEntries(Object.entries(brandPalette).map(([k, v]) => [k, v.hex]))).toEqual({
      ocean: '#168BEE',
      orange: '#FF9E25',
      green: '#43C9A0',
      lavender: '#8064E9',
      sunshine: '#FFCA50',
      cream: '#F5F0E9',
    });
  });

  it('derives the Home theme from it: ocean actions, ocean focus, green success, orange CTA', () => {
    const hue = (hex: string) => hexToOklch(hex).h;
    const ocean = hue(brandPalette.ocean.hex);
    for (const mode of ['light', 'dark'] as const) {
      const c = home[mode].colors;
      for (const token of ['primary', 'on-primary-soft', 'focus', 'path'] as const)
        expect(hueDistance(hue(c[token]), ocean), `${mode} ${token}`).toBeLessThan(6);
      expect(home[mode].gradients.cta).toContain(brandPalette.orange.hex);
    }
    expect(home.light.colors.focus).toBe(brandPalette.ocean.hex);
    expect(hueDistance(hue(home.light.colors.success), hue(brandPalette.green.hex))).toBeLessThan(
      12,
    );
  });

  it("gives every theme the guide's radii: 16 px controls, 24 px cards, round pills", () => {
    for (const theme of Object.values(themes)) expect(theme.shape.radius).toEqual(brandRadius);
    expect(brandRadius).toEqual({ control: '1rem', card: '1.5rem', pill: '999px' });
  });

  it('keeps feedback motion between 150 and 350 ms, on an 8 px grid', () => {
    const { scene, ...feedback } = motionDurations;
    for (const ms of Object.values(feedback)) expect(ms).toBeGreaterThanOrEqual(150);
    for (const ms of Object.values(feedback)) expect(ms).toBeLessThanOrEqual(350);
    expect(scene).toBeGreaterThan(350);
    expect(SPACING_STEP_PX).toBe(8);
  });

  it('emits the foundations once, in every theme, and easing utilities for Tailwind', () => {
    const css = generateThemeCss(Object.values(themes), home);
    const root = css.split(':root {')[1]!.split('}')[0]!;
    expect(root).toContain('--brand-ocean: #168BEE;');
    expect(root).toContain('--motion-base: 250ms;');
    expect(root).toContain('--space-step: 8px;');
    expect(css.split(':root {').length).toBe(2);
    const theme = css.split('@theme {')[1]!.split('}')[0]!;
    expect(theme).toContain('--ease-settle: cubic-bezier(0.34, 1.56, 0.64, 1);');
    expect(Object.keys(brandDeclarations())).toHaveLength(6 + 4 + 2 + 1);
  });
});
