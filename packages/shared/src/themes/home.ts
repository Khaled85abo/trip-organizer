import type { ThemeDefinition } from './types';

/**
 * Home: the theme outside a trip (sign-in, trip list, profile). The app's own
 * look from design/: a pastel sky fading into a warm peach horizon, navy type,
 * frosted cards and an orange call to action. Quieter than any trip theme, so
 * each trip still feels like its own place when you enter it.
 */
export const home: ThemeDefinition = {
  id: 'home',
  emoji: '🧭',
  defaultMode: 'light',
  light: {
    colors: {
      background: '#F0F3FB',
      surface: '#FFFFFFD9',
      'surface-raised': '#FFFFFF',
      'surface-sunken': '#E7EBF6',
      border: '#DCE2F0',
      'border-strong': '#6B76A0',
      text: '#1A2350',
      'text-muted': '#56607F',
      primary: '#2F4BD0',
      'on-primary': '#FFFFFF',
      'primary-soft': '#E4E9FD',
      'on-primary-soft': '#2840B0',
      accent: '#D9620A',
      'on-accent': '#2A1300',
      success: '#0E7A5A',
      'on-success': '#FFFFFF',
      warning: '#8A5A00',
      'on-warning': '#FFFFFF',
      danger: '#BF2430',
      'on-danger': '#FFFFFF',
      focus: '#2F4BD0',
      scrim: '#1A235066',
      path: '#5A72CC',
      'on-hero': '#1A2350',
      'on-cta': '#3A1800',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #D7E0FA 0%, #E9ECF8 55%, #FAE6D8 100%)',
      ambient:
        'radial-gradient(70% 45% at 12% 18%, #FFFFFFB3 0%, #FFFFFF00 70%), radial-gradient(60% 35% at 92% 48%, #FFFFFF8C 0%, #FFFFFF00 70%), linear-gradient(180deg, #DCE3FA 0%, #ECEFF9 32%, #F5F1F2 64%, #FAE8DC 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF99 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(180deg, #FFB54D 0%, #FF9B33 55%, #FF8A1F 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF inset, 0 2px 6px #1A23500A, 0 16px 36px -14px #2A3A8A33',
      raised: '0 1px 0 #FFFFFF inset, 0 24px 56px -18px #2A3A8A4D, 0 6px 16px -8px #2A3A8A26',
    },
    ambient: [],
  },
  dark: {
    colors: {
      background: '#0B112C',
      surface: '#FFFFFF0F',
      'surface-raised': '#1A2147',
      'surface-sunken': '#0A0F26',
      border: '#FFFFFF1F',
      'border-strong': '#8792BD',
      text: '#EEF2FF',
      'text-muted': '#B0B8D9',
      primary: '#9DB4FF',
      'on-primary': '#0A1A44',
      'primary-soft': '#1E2B5C',
      'on-primary-soft': '#CCD9FF',
      accent: '#FF9F4A',
      'on-accent': '#2A1300',
      success: '#5FD3A6',
      'on-success': '#04241A',
      warning: '#F2C14E',
      'on-warning': '#241A00',
      danger: '#FF8F8F',
      'on-danger': '#2B0505',
      focus: '#9DB4FF',
      scrim: '#000000B3',
      path: '#9DB4FF',
      'on-hero': '#EEF2FF',
      'on-cta': '#3A1800',
    },
    gradients: {
      hero: 'linear-gradient(180deg, #1B2563 0%, #222E6B 55%, #3A2D5C 100%)',
      ambient:
        'radial-gradient(70% 45% at 15% 10%, #3A4BA640 0%, #3A4BA600 70%), radial-gradient(60% 40% at 90% 70%, #6B3FA033 0%, #6B3FA000 70%), linear-gradient(180deg, #0D1330 0%, #111940 60%, #1B1A3D 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF12 50%, #FFFFFF00 70%)',
      cta: 'linear-gradient(180deg, #FFB54D 0%, #FF9B33 55%, #FF8A1F 100%)',
    },
    shadows: {
      card: '0 1px 0 #FFFFFF14 inset, 0 16px 36px -14px #00000099',
      raised: '0 1px 0 #FFFFFF1A inset, 0 24px 56px -18px #000000B3',
    },
    ambient: [],
  },
  typography: {
    latin: {
      display: { family: 'Plus Jakarta Sans', fallback: 'system-ui, sans-serif' },
      body: { family: 'Plus Jakarta Sans', fallback: 'system-ui, sans-serif' },
    },
    arabic: {
      display: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
      body: { family: 'IBM Plex Sans Arabic', fallback: 'system-ui, sans-serif' },
    },
  },
  shape: {
    radius: { card: '1.75rem', control: '1rem', pill: '999px' },
    cardStyle: 'glass',
  },
  texture: 'none',
  ambient: 'none',
  celebration: { particles: ['confetti'] },
  motion: 'crisp',
};
