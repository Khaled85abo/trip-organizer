import { brandRadius } from './brand';
import type { ThemeDefinition } from './types';

/**
 * ⛵ Archipelago (Skärgård): summer by the sea, boats, islands. Light-first.
 * The look of design/: a hazy sky over the water fading into a peach horizon,
 * navy type, frosted cards, sea-blue selection and a sunny orange call to
 * action. Dark mode is the same coast at dusk.
 */
export const archipelago: ThemeDefinition = {
  id: 'archipelago',
  emoji: '⛵',
  defaultMode: 'light',
  light: {
    colors: {
      background: '#EAF3FB',
      surface: '#FFFFFFD9',
      'surface-raised': '#FFFFFF',
      'surface-sunken': '#E2ECF6',
      border: '#D6E2EE',
      'border-strong': '#62789A',
      text: '#14254A',
      'text-muted': '#4E6182',
      primary: '#1764C0',
      'on-primary': '#FFFFFF',
      'primary-soft': '#DDEBFB',
      'on-primary-soft': '#124F99',
      accent: '#D65F0B',
      'on-accent': '#2A1300',
      success: '#0E7A5A',
      'on-success': '#FFFFFF',
      warning: '#8A5A00',
      'on-warning': '#FFFFFF',
      danger: '#BF2430',
      'on-danger': '#FFFFFF',
      focus: '#1764C0',
      scrim: '#14254A66',
      path: '#4A86C8',
      'on-hero': '#14254A',
      'on-cta': '#3A1800',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #C9E1F7 0%, #E2EEF8 55%, #FBE3D0 100%)',
      ambient:
        'radial-gradient(75% 40% at 10% 26%, #FFFFFFB3 0%, #FFFFFF00 70%), radial-gradient(65% 30% at 95% 58%, #FFFFFF99 0%, #FFFFFF00 70%), radial-gradient(80% 30% at 30% 82%, #FFFFFF80 0%, #FFFFFF00 70%), linear-gradient(180deg, #CBE2F8 0%, #E4EEF8 26%, #F3EFEA 58%, #FBE4D2 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF99 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(180deg, #FFB547 0%, #FF9A30 55%, #FF861C 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF inset, 0 2px 6px #14254A0A, 0 16px 36px -14px #1E4C8A33',
      raised: '0 1px 0 #FFFFFF inset, 0 24px 56px -18px #1E4C8A4D, 0 6px 16px -8px #1E4C8A26',
    },
    ambient: ['#8EC4EC', '#B9DBF4', '#FFFFFF', '#FBE3D0'],
  },
  dark: {
    colors: {
      background: '#07172A',
      surface: '#FFFFFF0C',
      'surface-raised': '#10283E',
      'surface-sunken': '#06131F',
      border: '#FFFFFF1C',
      'border-strong': '#6F8EAA',
      text: '#E8F1F8',
      'text-muted': '#A6BBCD',
      primary: '#7DC0F2',
      'on-primary': '#05223A',
      'primary-soft': '#123553',
      'on-primary-soft': '#C2E2FA',
      accent: '#FF9A52',
      'on-accent': '#2A1300',
      success: '#62D6A0',
      'on-success': '#062014',
      warning: '#F2C14E',
      'on-warning': '#241A00',
      danger: '#FF8F80',
      'on-danger': '#2A0602',
      focus: '#7DC0F2',
      scrim: '#000000B3',
      path: '#7DC0F2',
      'on-hero': '#E8F1F8',
      'on-cta': '#3A1800',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #0E2F4F 0%, #133A5C 55%, #3A2F4C 100%)',
      ambient:
        'radial-gradient(70% 40% at 85% 12%, #FFB54714 0%, #FFB54700 70%), radial-gradient(60% 35% at 10% 60%, #7DC0F214 0%, #7DC0F200 70%), linear-gradient(180deg, #0C2740 0%, #0A1E33 45%, #171F36 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF14 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(180deg, #FFB547 0%, #FF9A30 55%, #FF861C 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF14 inset, 0 16px 36px -14px #00000099',
      raised: '0 1px 0 #FFFFFF1A inset, 0 24px 56px -18px #000000B3',
    },
    ambient: ['#2F7EA6', '#7DC0F2', '#1D5E80', '#E8F1F8'],
  },
  typography: {
    latin: {
      display: { family: 'Plus Jakarta Sans', fallback: 'system-ui, sans-serif' },
      body: { family: 'Plus Jakarta Sans', fallback: 'system-ui, sans-serif' },
    },
    arabic: {
      display: { family: 'Readex Pro', fallback: 'system-ui, sans-serif' },
      body: { family: 'Readex Pro', fallback: 'system-ui, sans-serif' },
    },
    // Readex Pro has no Persian letters (پ چ ژ گ ک ی).
    arabicExtended: {
      display: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
      body: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
    },
    // Plus Jakarta Sans has no Cyrillic letters; Manrope is close in shape and has them.
    cyrillic: {
      display: { family: 'Manrope', fallback: 'system-ui, sans-serif' },
      body: { family: 'Manrope', fallback: 'system-ui, sans-serif' },
    },
  },
  shape: {
    radius: brandRadius,
    cardStyle: 'glass',
  },
  texture: 'none',
  ambient: 'waves',
  celebration: { particles: ['bubble', 'sailboat'] },
  motion: 'floaty',
};
