import { arabicScriptLanguages, cyrillicScriptLanguages } from '../i18n/locales';
import { brandDeclarations, motionEasings } from './brand';
import { deriveSafetyTokens } from './safety';
import type { CardStyle, FontFace, Mode, ThemeDefinition } from './types';

/**
 * Turns theme definitions into CSS (docs/05-design-system.md#token-architecture):
 *
 * - an `@theme` block so Tailwind v4 generates `bg-surface`, `text-primary`,
 *   `rounded-card`, … utilities that read CSS variables, with the default
 *   palette removed so only semantic colours exist;
 * - per-theme rules under `[data-theme]` and `[data-theme][data-mode]`
 *   that set those variables. `data-mode="auto"` follows the device.
 *
 * `data-theme` and `data-mode` always sit on the same element: the variables
 * resolve where they are declared, so a nested theme (a trip inside the app)
 * gets its own fonts and colours, not the page's.
 */

/** CSS variable that the web app's font loader (next/font) exposes for a family. */
export function fontVariableName(family: string): string {
  return `--ff-${family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

/** Every font family any theme uses, for the web app's font loader. */
export function allFontFamilies(themes: ThemeDefinition[]): string[] {
  const set = new Set<string>();
  for (const t of themes) {
    const { latin, arabic, arabicExtended, cyrillic } = t.typography;
    for (const script of [latin, arabic, arabicExtended, cyrillic].filter((s) => s !== undefined)) {
      set.add(script.display.family);
      set.add(script.body.family);
    }
  }
  return [...set].sort();
}

const fontStack = (f: FontFace) => `var(${fontVariableName(f.family)}), ${f.fallback}`;

const NOISE_TEXTURE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.06'/%3E%3C/svg%3E\")";

const cardStyles: Record<CardStyle, Record<string, string>> = {
  flat: { '--card-shadow': 'none', '--card-backdrop': 'none', '--card-border-width': '1px' },
  raised: {
    '--card-shadow': 'var(--shadow-card)',
    '--card-backdrop': 'none',
    '--card-border-width': '0px',
  },
  glass: {
    '--card-shadow': 'var(--shadow-card)',
    '--card-backdrop': 'blur(20px) saturate(1.5)',
    '--card-border-width': '1px',
    // A frosted rim rather than a drawn line.
    '--card-border-color': 'color-mix(in srgb, var(--color-surface-raised) 70%, transparent)',
  },
  paper: {
    '--card-shadow': 'var(--shadow-card)',
    '--card-backdrop': 'none',
    '--card-border-width': '1px',
  },
};

function modeDeclarations(theme: ThemeDefinition, mode: Mode): Record<string, string> {
  const tokens = theme[mode];
  const decl: Record<string, string> = { 'color-scheme': mode };
  for (const [name, value] of Object.entries(tokens.colors)) decl[`--color-${name}`] = value;
  for (const [name, value] of Object.entries(deriveSafetyTokens(tokens, mode))) {
    decl[`--color-${name}`] = value;
  }
  for (const [name, value] of Object.entries(tokens.gradients)) decl[`--gradient-${name}`] = value;
  decl['--shadow-card'] = tokens.shadows.card;
  decl['--shadow-raised'] = tokens.shadows.raised;
  decl['--ambient-colors'] = tokens.ambient.length ? tokens.ambient.join(' ') : 'none';
  return decl;
}

function sharedDeclarations(theme: ThemeDefinition): Record<string, string> {
  return {
    '--font-display': fontStack(theme.typography.latin.display),
    '--font-body': fontStack(theme.typography.latin.body),
    '--radius-card': theme.shape.radius.card,
    '--radius-control': theme.shape.radius.control,
    '--radius-pill': theme.shape.radius.pill,
    '--texture-image': theme.texture === 'noise' ? NOISE_TEXTURE : 'none',
    ...cardStyles[theme.shape.cardStyle],
  };
}

function block(selector: string, decl: Record<string, string>, indent = ''): string {
  const body = Object.entries(decl)
    .map(([k, v]) => `${indent}  ${k}: ${v};`)
    .join('\n');
  return `${indent}${selector} {\n${body}\n${indent}}`;
}

/** One theme's rules (light, dark, auto, Arabic, Cyrillic), e.g. for the Keycloak login theme. */
export function themeRules(theme: ThemeDefinition): string {
  const sel = `[data-theme='${theme.id}']`;
  const extended = theme.typography.arabicExtended ?? theme.typography.arabic;
  const { cyrillic } = theme.typography;
  const other: Mode = theme.defaultMode === 'light' ? 'dark' : 'light';
  return [
    `/* ${theme.emoji} ${theme.id} */`,
    block(sel, { ...sharedDeclarations(theme), ...modeDeclarations(theme, theme.defaultMode) }),
    block(`${sel}[data-mode='${other}']`, modeDeclarations(theme, other)),
    `@media (prefers-color-scheme: ${other}) {\n${block(
      `${sel}[data-mode='auto']`,
      modeDeclarations(theme, other),
      '  ',
    )}\n}`,
    block(`${sel}:lang(ar)`, {
      '--font-display': fontStack(theme.typography.arabic.display),
      '--font-body': fontStack(theme.typography.arabic.body),
    }),
    // The other languages in Arabic script (Persian) need a pair that has their letters.
    block(
      arabicScriptLanguages
        .filter((l) => l !== 'ar')
        .map((l) => `${sel}:lang(${l})`)
        .join(',\n'),
      {
        '--font-display': fontStack(extended.display),
        '--font-body': fontStack(extended.body),
      },
    ),
    // Cyrillic (Russian), when the Latin pair lacks its letters.
    ...(cyrillic
      ? [
          block(cyrillicScriptLanguages.map((l) => `${sel}:lang(${l})`).join(',\n'), {
            '--font-display': fontStack(cyrillic.display),
            '--font-body': fontStack(cyrillic.body),
          }),
        ]
      : []),
  ].join('\n\n');
}

/**
 * Tailwind `@theme` defaults. Values come from the fallback theme so markup
 * outside any `[data-theme]` still renders sensibly.
 */
function tailwindTheme(fallback: ThemeDefinition): string {
  const decl: Record<string, string> = { '--color-*': 'initial' };
  const mode = modeDeclarations(fallback, fallback.defaultMode);
  for (const [k, v] of Object.entries(mode)) if (k.startsWith('--color-')) decl[k] = v;
  const shared = sharedDeclarations(fallback);
  decl['--font-display'] = shared['--font-display']!;
  decl['--font-body'] = shared['--font-body']!;
  decl['--radius-card'] = shared['--radius-card']!;
  decl['--radius-control'] = shared['--radius-control']!;
  decl['--radius-pill'] = shared['--radius-pill']!;
  decl['--shadow-card'] = mode['--shadow-card']!;
  decl['--shadow-raised'] = mode['--shadow-raised']!;
  // `ease-standard` and `ease-settle` utilities, from the brand foundations.
  for (const [name, curve] of Object.entries(motionEasings)) decl[`--ease-${name}`] = curve;
  return block('@theme', decl);
}

export function generateThemeCss(themes: ThemeDefinition[], fallback: ThemeDefinition): string {
  return [
    '/* GENERATED by packages/shared/scripts/build-theme-css.ts. Do not edit. */',
    tailwindTheme(fallback),
    `/* Brand foundations (themes/brand.ts): the same in every theme. */\n${block(':root', brandDeclarations())}`,
    ...themes.map(themeRules),
    '',
  ].join('\n\n');
}
