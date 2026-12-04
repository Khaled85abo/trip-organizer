import { composite, contrastRatio, parseHex, toHex } from '../color/color';
import { deriveSafetyTokens, type SafetyTokenName } from './safety';
import type { ColorTokenName, Mode, ThemeDefinition } from './types';

type AnyToken = ColorTokenName | SafetyTokenName;

export interface ContrastRule {
  fg: AnyToken;
  bg: AnyToken;
  /** WCAG 2.2 AA: 4.5 for body text, 3 for large text and UI components. */
  min: number;
}

const surfaces = ['background', 'surface', 'surface-raised', 'surface-sunken'] as const;
const onFilled = (name: 'primary' | 'accent' | 'success' | 'warning' | 'danger'): ContrastRule => ({
  fg: `on-${name}`,
  bg: name,
  min: 4.5,
});

/**
 * The pairs every theme must pass, in light and dark. A theme that fails any of
 * them cannot be merged (docs/05-design-system.md#accessibility-wcag-22-aa).
 */
export const contrastRules: ContrastRule[] = [
  ...surfaces.map((bg): ContrastRule => ({ fg: 'text', bg, min: 4.5 })),
  ...(['background', 'surface', 'surface-raised'] as const).map((bg): ContrastRule => ({
    fg: 'text-muted',
    bg,
    min: 4.5,
  })),
  // Primary doubles as link and emphasis text.
  { fg: 'primary', bg: 'background', min: 4.5 },
  { fg: 'primary', bg: 'surface', min: 4.5 },
  onFilled('primary'),
  { fg: 'on-primary-soft', bg: 'primary-soft', min: 4.5 },
  // Accent is a UI colour (badges, focused point), not body text.
  { fg: 'accent', bg: 'background', min: 3 },
  { fg: 'accent', bg: 'surface', min: 3 },
  onFilled('accent'),
  ...(['success', 'warning', 'danger'] as const).flatMap((name): ContrastRule[] => [
    { fg: name, bg: 'surface', min: 4.5 },
    { fg: name, bg: 'background', min: 4.5 },
    onFilled(name),
  ]),
  { fg: 'border-strong', bg: 'surface', min: 3 },
  { fg: 'border-strong', bg: 'background', min: 3 },
  { fg: 'focus', bg: 'background', min: 3 },
  { fg: 'focus', bg: 'surface', min: 3 },
  { fg: 'path', bg: 'background', min: 3 },
  // Safety tokens: derived, but tested like everything else.
  { fg: 'on-allergen-severe', bg: 'allergen-severe', min: 4.5 },
  { fg: 'allergen-severe', bg: 'surface', min: 3 },
  { fg: 'allergen-allergy', bg: 'allergen-allergy-soft', min: 4.5 },
  { fg: 'allergen-allergy', bg: 'surface', min: 4.5 },
  { fg: 'allergen-intolerance', bg: 'allergen-intolerance-soft', min: 4.5 },
  { fg: 'allergen-intolerance', bg: 'surface', min: 4.5 },
];

export interface ContrastResult extends ContrastRule {
  mode: Mode;
  ratio: number;
  pass: boolean;
  /** For gradient checks: the colour stop tested. */
  stop?: string;
}

/** All colour tokens a mode resolves to, as opaque colours over the page background. */
export function resolvedColors(theme: ThemeDefinition, mode: Mode): Record<AnyToken, string> {
  const tokens = theme[mode];
  const all: Record<string, string> = { ...tokens.colors, ...deriveSafetyTokens(tokens, mode) };
  const page = parseHex(tokens.colors.background);
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(all)) {
    out[name] = toHex(composite(parseHex(value), page));
  }
  return out as Record<AnyToken, string>;
}

/** The hex colour stops of a CSS gradient string. */
export function gradientStops(gradient: string): string[] {
  return gradient.match(/#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b/g) ?? [];
}

export function checkThemeContrast(theme: ThemeDefinition): ContrastResult[] {
  const results: ContrastResult[] = [];
  for (const mode of ['light', 'dark'] as const) {
    const tokens = theme[mode];
    // Hero and call-to-action text must read on every part of the gradient behind it.
    for (const [fg, gradient] of [
      ['on-hero', tokens.gradients.hero],
      ['on-cta', tokens.gradients.cta],
    ] as const) {
      for (const stop of gradientStops(gradient)) {
        const ratio = contrastRatio(tokens.colors[fg], stop, tokens.colors.background);
        results.push({ fg, bg: 'background', min: 4.5, mode, ratio, pass: ratio >= 4.5, stop });
      }
    }
    const all: Record<string, string> = { ...tokens.colors, ...deriveSafetyTokens(tokens, mode) };
    const page = tokens.colors.background;
    for (const rule of contrastRules) {
      // Translucent backgrounds sit on the page; translucent foregrounds on their background.
      const ratio = contrastRatio(all[rule.fg]!, all[rule.bg]!, page);
      results.push({ ...rule, mode, ratio, pass: ratio >= rule.min });
    }
  }
  return results;
}
