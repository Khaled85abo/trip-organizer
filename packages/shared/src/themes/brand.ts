import type { HexColor } from './types';

/**
 * The brand foundations from the visual direction guide
 * (design/travel_app_visual_direction_and_icon_design_guide.pdf,
 * docs/05-design-system.md#foundations): one palette, shape, spacing and
 * motion for the whole app.
 *
 * Themes keep their own semantic colours (types.ts), so a trip can still
 * look like its own place. The brand colours are what the Home theme's
 * semantic colours are derived from (contrast-corrected where they carry
 * text), and what the feature icons' halos and state accents use in every
 * theme. They are decorative: text never sits on them without a semantic
 * token that passes the contrast gate.
 */
export const brandColorNames = [
  'ocean',
  'orange',
  'green',
  'lavender',
  'sunshine',
  'cream',
] as const;
export type BrandColorName = (typeof brandColorNames)[number];

export const brandPalette: Record<BrandColorName, { hex: HexColor; use: string }> = {
  ocean: { hex: '#168BEE', use: 'Primary actions, links, active navigation' },
  orange: { hex: '#FF9E25', use: 'Primary call to action, food, highlights' },
  green: { hex: '#43C9A0', use: 'Success, completed states, healthy choices' },
  lavender: { hex: '#8064E9', use: 'Secondary features, help, special activities' },
  sunshine: { hex: '#FFCA50', use: 'Rewards, attention accents, cheerful details' },
  cream: { hex: '#F5F0E9', use: 'Soft surfaces and warm neutral backgrounds' },
};

/** Spacing moves in 8 px steps (Tailwind 2, 4, 6, 8, …); 4 px only inside dense controls. */
export const SPACING_STEP_PX = 8;

/** Controls 16 px, cards 24 px (the guide's 16–24 px), pills fully round. Every theme uses these. */
export const brandRadius = { card: '1.5rem', control: '1rem', pill: '999px' } as const;

/**
 * Motion durations in milliseconds. Feedback stays between 150 and 350 ms;
 * only a meaningful scene change takes longer. No continuous loops, and
 * reduced motion is respected everywhere (styles/globals.css).
 */
export const motionDurations = { quick: 150, base: 250, slow: 350, scene: 600 } as const;
export type MotionDuration = keyof typeof motionDurations;

export const motionEasings = {
  /** Most feedback: quick out, soft landing. */
  standard: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  /** Scale-and-settle (a saved favourite, a badge arriving): a small overshoot. */
  settle: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
} as const;

/** The foundations as CSS custom properties, the same in every theme and mode. */
export function brandDeclarations(): Record<string, string> {
  const decl: Record<string, string> = {};
  for (const name of brandColorNames) decl[`--brand-${name}`] = brandPalette[name].hex;
  for (const [name, ms] of Object.entries(motionDurations)) decl[`--motion-${name}`] = `${ms}ms`;
  for (const [name, curve] of Object.entries(motionEasings)) decl[`--ease-${name}`] = curve;
  decl['--space-step'] = `${SPACING_STEP_PX}px`;
  return decl;
}
