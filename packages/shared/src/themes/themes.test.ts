import { describe, expect, it } from 'vitest';
import { contrastRatio, hexToOklch, hueDistance, isHexColor } from '../color/color';
import { checkThemeContrast } from './contrast';
import { allFontFamilies, fontVariableName, generateThemeCss } from './css';
import { getTheme, isTripThemeId, themes, tripThemeIds } from './registry';
import { deriveSafetyTokens, safetyHues } from './safety';
import { springPresets } from './springs';
import { colorTokenNames } from './types';

const all = Object.values(themes);

describe.each(all.map((t) => [t.id, t] as const))('theme %s', (_id, theme) => {
  // The contrast gate: a theme that fails cannot be merged.
  it('passes WCAG 2.2 AA contrast in light and dark', () => {
    const failures = checkThemeContrast(theme)
      .filter((r) => !r.pass)
      .map(
        (r) => `${r.mode}: ${r.fg} on ${r.stop ?? r.bg} = ${r.ratio.toFixed(2)} (needs ${r.min})`,
      );
    expect(failures).toEqual([]);
  });

  it('defines every semantic colour as a hex colour in both modes', () => {
    for (const mode of ['light', 'dark'] as const) {
      for (const name of colorTokenNames) {
        expect(isHexColor(theme[mode].colors[name]), `${mode} ${name}`).toBe(true);
      }
    }
  });

  it('keeps safety colours in their fixed hue family', () => {
    for (const mode of ['light', 'dark'] as const) {
      const s = deriveSafetyTokens(theme[mode], mode);
      expect(hueDistance(hexToOklch(s['allergen-severe']).h, safetyHues.severe)).toBeLessThan(4);
      expect(hueDistance(hexToOklch(s['allergen-allergy']).h, safetyHues.allergy)).toBeLessThan(4);
      expect(
        hueDistance(hexToOklch(s['allergen-intolerance']).h, safetyHues.intolerance),
      ).toBeLessThan(4);
      expect(contrastRatio(s['on-allergen-severe'], s['allergen-severe'])).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it('tests hero text against every colour stop of the hero gradient', () => {
    const heroChecks = checkThemeContrast(theme).filter((r) => r.stop);
    expect(heroChecks.length).toBeGreaterThanOrEqual(6);
  });

  it('uses a known spring personality', () => {
    expect(springPresets[theme.motion]).toBeDefined();
  });
});

describe('theme registry', () => {
  it('offers Archipelago and Winter Aurora for trips, not Home', () => {
    expect(tripThemeIds).toEqual(['archipelago', 'winter-aurora']);
    expect(isTripThemeId('home')).toBe(false);
  });

  it('covers both ends of the token system: one light-first, one dark-first', () => {
    const modes = tripThemeIds.map((id) => themes[id].defaultMode).sort();
    expect(modes).toEqual(['dark', 'light']);
  });

  it('falls back to Home for unknown ids', () => {
    expect(getTheme('nope').id).toBe('home');
    expect(getTheme(undefined).id).toBe('home');
  });
});

describe('theme CSS', () => {
  const css = generateThemeCss(all, themes.home);

  it('maps semantic tokens into Tailwind and removes the default palette', () => {
    expect(css).toMatch(/@theme \{\n\s+--color-\*: initial;/);
    for (const name of colorTokenNames) expect(css).toContain(`--color-${name}:`);
    expect(css).toContain('--color-allergen-severe:');
  });

  it('emits a default, an explicit-mode and an auto-mode rule per theme', () => {
    for (const theme of all) {
      const other = theme.defaultMode === 'light' ? 'dark' : 'light';
      expect(css).toContain(`[data-theme='${theme.id}'] {`);
      expect(css).toContain(`[data-theme='${theme.id}'][data-mode='${other}'] {`);
      expect(css).toContain(`@media (prefers-color-scheme: ${other})`);
      expect(css).toContain(`[data-theme='${theme.id}']:lang(ar) {`);
      expect(css).toContain(`[data-theme='${theme.id}']:lang(fa) {`);
    }
  });

  it('switches to the Arabic font pair under :lang(ar)', () => {
    const block = css.split("[data-theme='archipelago']:lang(ar) {")[1]!.split('}')[0]!;
    expect(block).toContain(fontVariableName('Readex Pro'));
  });

  it('gives Persian a pair that has its letters', () => {
    // Readex Pro lacks پ چ ژ گ ک ی, so Archipelago sets IBM Plex Sans Arabic for Persian.
    const archipelago = css.split("[data-theme='archipelago']:lang(fa) {")[1]!.split('}')[0]!;
    expect(archipelago).toContain(fontVariableName('IBM Plex Sans Arabic'));
    const home = css.split("[data-theme='home']:lang(fa) {")[1]!.split('}')[0]!;
    expect(home).toContain(fontVariableName('IBM Plex Sans Arabic'));
  });

  it('gives Russian a pair that has its letters', () => {
    // Plus Jakarta Sans and Space Grotesk have no Cyrillic letters.
    for (const id of ['archipelago', 'home', 'winter-aurora']) {
      const rule = css.split(`[data-theme='${id}']:lang(ru) {`)[1]!.split('}')[0]!;
      expect(rule, id).toContain(fontVariableName('Manrope'));
      expect(rule, id).not.toContain(fontVariableName('Plus Jakarta Sans'));
      expect(rule, id).not.toContain(fontVariableName('Space Grotesk'));
    }
  });

  it('names font variables predictably for the font loader', () => {
    expect(fontVariableName('DM Serif Display')).toBe('--ff-dm-serif-display');
    expect(allFontFamilies(all)).toContain('IBM Plex Sans Arabic');
  });
});
