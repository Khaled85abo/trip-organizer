/**
 * The theme contract. A theme is a package, not a palette (see
 * docs/05-design-system.md#theme-system): colour tokens per mode, gradients,
 * typography (Latin and Arabic), shape, texture, ambient effect, celebration,
 * and motion personality.
 *
 * Components only ever use the semantic tokens below. A theme that leaves one
 * out does not compile.
 */

export const colorTokenNames = [
  /** Page background behind everything. */
  'background',
  /** Cards and list rows. May be translucent (glass). */
  'surface',
  /** Sheets, popovers, focus cards. */
  'surface-raised',
  /** Inputs and wells. */
  'surface-sunken',
  /** Decorative dividers. No contrast requirement. */
  'border',
  /** Boundaries of interactive controls. 3:1 against surfaces. */
  'border-strong',
  'text',
  /** Secondary text. Still 4.5:1, never decorative grey. */
  'text-muted',
  /** Brand action colour. Usable as text (4.5:1 on surfaces). */
  'primary',
  'on-primary',
  /** Tinted background for selected chips and highlights. */
  'primary-soft',
  'on-primary-soft',
  /** Theme accent: badges, highlights, the focused journey point. */
  'accent',
  'on-accent',
  'success',
  'on-success',
  'warning',
  'on-warning',
  'danger',
  'on-danger',
  /** Focus rings. 3:1 against background and surface. */
  'focus',
  /** Behind sheets and dialogs. */
  'scrim',
  /** The Journey view path line. */
  'path',
  /** Text over the hero gradient. Tested against every colour stop of it. */
  'on-hero',
  /** Text on the call-to-action gradient. Tested against every colour stop of it. */
  'on-cta',
] as const;

export type ColorTokenName = (typeof colorTokenNames)[number];

/** Hex colours only (`#rrggbb` or `#rrggbbaa`), so they can be contrast-tested. */
export type HexColor = `#${string}`;

export type ColorTokens = Record<ColorTokenName, HexColor>;

export type Mode = 'light' | 'dark';
/** What a member or organizer picks. `auto` follows the device. */
export type ModePreference = Mode | 'auto';

export interface ModeTokens {
  colors: ColorTokens;
  gradients: {
    /** Cover and hero areas. */
    hero: string;
    /** Slow background wash behind the ambient layer. */
    ambient: string;
    /** Light sweep across raised cards. */
    sheen: string;
    /**
     * The main action of a screen (save, confirm, join) and the "now" marker
     * on the Journey path: a bright, glossy fill with `on-cta` text.
     */
    cta: string;
  };
  shadows: {
    card: string;
    raised: string;
  };
  /** Colours handed to the ambient effect's canvas. */
  ambient: HexColor[];
}

export interface FontFace {
  /** Family name as published (Google Fonts name). */
  family: string;
  /** Generic fallback stack. */
  fallback: string;
}

export interface Typography {
  latin: { display: FontFace; body: FontFace };
  arabic: { display: FontFace; body: FontFace };
  /**
   * For the other languages written in Arabic script (Persian, later Urdu or
   * Kurdish), whose letters (پ چ ژ گ ک ی) some Arabic fonts lack. A letter
   * from a fallback font does not join its neighbours, so the whole pair must
   * cover them. Defaults to `arabic`.
   */
  arabicExtended?: { display: FontFace; body: FontFace };
  /**
   * For languages written in Cyrillic (Russian, later Ukrainian), when the
   * Latin pair lacks their letters: Plus Jakarta Sans and Space Grotesk have
   * none. A letter from a fallback font would sit in another face beside the
   * Latin place names, so the whole pair is swapped. Defaults to `latin`.
   */
  cyrillic?: { display: FontFace; body: FontFace };
}

export type CardStyle = 'flat' | 'glass' | 'paper' | 'raised';
export type Texture = 'none' | 'noise';

export type SpringPersonality = 'bouncy' | 'floaty' | 'gentle' | 'silky' | 'crisp' | 'graceful';

export type AmbientEffectId = 'none' | 'waves' | 'aurora';

export type CelebrationParticle =
  'confetti' | 'bubble' | 'sailboat' | 'star' | 'snowflake' | 'petal' | 'leaf';

export interface ThemeDefinition {
  id: string;
  emoji: string;
  /** The mode the theme is designed around. Previews and `auto` fallback use it. */
  defaultMode: Mode;
  light: ModeTokens;
  dark: ModeTokens;
  typography: Typography;
  shape: {
    radius: { card: string; control: string; pill: string };
    cardStyle: CardStyle;
  };
  texture: Texture;
  ambient: AmbientEffectId;
  celebration: { particles: CelebrationParticle[] };
  motion: SpringPersonality;
}
