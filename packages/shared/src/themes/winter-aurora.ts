import { brandRadius } from './brand';
import type { ThemeDefinition } from './types';

/**
 * 🌌 Winter Aurora (Norrsken): polar night, northern lights. Dark-first.
 * Palette from docs/05-design-system.md: polar night #0B1026 · frosted glass
 * rgba(255,255,255,0.08) · aurora #3CF2B5 → #6C7CFF → #C46BFF · snow #EAF2FF ·
 * light variant base #F4F7FF.
 */
export const winterAurora: ThemeDefinition = {
  id: 'winter-aurora',
  emoji: '🌌',
  defaultMode: 'dark',
  light: {
    colors: {
      background: '#F4F7FF',
      surface: '#FFFFFFD9',
      'surface-raised': '#FFFFFF',
      'surface-sunken': '#E8EDFB',
      border: '#D6DDF3',
      'border-strong': '#6F7CA3',
      text: '#121836',
      'text-muted': '#4B5578',
      primary: '#3442C9',
      'on-primary': '#FFFFFF',
      'primary-soft': '#E3E6FF',
      'on-primary-soft': '#2A35A8',
      accent: '#7E2BC4',
      'on-accent': '#FFFFFF',
      success: '#0F7A55',
      'on-success': '#FFFFFF',
      warning: '#875F00',
      'on-warning': '#FFFFFF',
      danger: '#B81D42',
      'on-danger': '#FFFFFF',
      focus: '#3442C9',
      scrim: '#121836A6',
      path: '#5B6BF0',
      'on-hero': '#121836',
      'on-cta': '#121836',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #D6DCFF 0%, #E6E8FF 50%, #D9F6EC 100%)',
      ambient:
        'radial-gradient(70% 40% at 12% 20%, #FFFFFFB3 0%, #FFFFFF00 70%), radial-gradient(60% 35% at 90% 55%, #C9F5E499 0%, #C9F5E400 70%), linear-gradient(180deg, #D9DEFF 0%, #EAEBFF 35%, #F1F2FD 62%, #E2F7EF 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFFA6 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(135deg, #8AF2CF 0%, #A9B4FF 55%, #DDB0FF 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF inset, 0 2px 6px #1218360A, 0 16px 36px -14px #3442C933',
      raised: '0 1px 0 #FFFFFF inset, 0 24px 56px -18px #3442C94D, 0 6px 16px -8px #3442C926',
    },
    ambient: ['#3CF2B5', '#6C7CFF', '#C46BFF', '#B9C6FF'],
  },
  dark: {
    colors: {
      background: '#0B1026',
      surface: '#FFFFFF14',
      'surface-raised': '#1B2142',
      'surface-sunken': '#060A1A',
      border: '#FFFFFF1F',
      'border-strong': '#8A96C4',
      text: '#EAF2FF',
      'text-muted': '#AAB6DA',
      primary: '#3CF2B5',
      'on-primary': '#04261B',
      'primary-soft': '#173A48',
      'on-primary-soft': '#A8F8DC',
      accent: '#C98AFF',
      'on-accent': '#1C0630',
      success: '#5BE3A6',
      'on-success': '#04261B',
      warning: '#FFD166',
      'on-warning': '#2A1E00',
      danger: '#FF8FA3',
      'on-danger': '#2E0510',
      focus: '#8C99FF',
      scrim: '#000000B3',
      path: '#8C99FF',
      'on-hero': '#EAF2FF',
      'on-cta': '#0B1026',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #121A45 0%, #182257 55%, #23255E 100%)',
      ambient:
        'radial-gradient(80% 45% at 20% 0%, #3CF2B51F 0%, #3CF2B500 70%), radial-gradient(70% 40% at 90% 20%, #C46BFF1A 0%, #C46BFF00 70%), linear-gradient(180deg, #0B1026 0%, #0E1533 55%, #121A3D 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF1A 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(135deg, #5CF2C2 0%, #8C99FF 55%, #CE8CFF 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF0F inset, 0 8px 24px #00000059',
      raised: '0 12px 40px #00000080',
    },
    ambient: ['#3CF2B5', '#6C7CFF', '#C46BFF', '#EAF2FF'],
  },
  typography: {
    latin: {
      display: { family: 'Space Grotesk', fallback: 'system-ui, sans-serif' },
      body: { family: 'Inter', fallback: 'system-ui, sans-serif' },
    },
    arabic: {
      display: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
      body: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
    },
    // Space Grotesk has no Cyrillic letters, so headings take Manrope; Inter, the body font, has them.
    cyrillic: {
      display: { family: 'Manrope', fallback: 'system-ui, sans-serif' },
      body: { family: 'Inter', fallback: 'system-ui, sans-serif' },
    },
  },
  shape: {
    radius: brandRadius,
    cardStyle: 'glass',
  },
  texture: 'noise',
  ambient: 'aurora',
  celebration: { particles: ['star', 'snowflake'] },
  motion: 'silky',
};
