import type { ThemeDefinition } from './types';

/**
 * ⛵ Archipelago (Skärgård): summer by the sea, boats, islands. Light-first.
 * Palette from docs/05-design-system.md: sea mist #F3F8FB · deep sea #0E4C6E ·
 * buoy red #E9573F · sand #E8DCC4 · foam #FFFFFF · dark base #071B27.
 * Buoy red is deepened where it carries text so it passes AA.
 */
export const archipelago: ThemeDefinition = {
  id: 'archipelago',
  emoji: '⛵',
  defaultMode: 'light',
  light: {
    colors: {
      background: '#F3F8FB',
      surface: '#FFFFFF',
      'surface-raised': '#FFFFFF',
      'surface-sunken': '#E7F0F5',
      border: '#D5E3EB',
      'border-strong': '#6A8798',
      text: '#0B2A3C',
      'text-muted': '#45606F',
      primary: '#0E4C6E',
      'on-primary': '#FFFFFF',
      'primary-soft': '#DCEBF3',
      'on-primary-soft': '#0B3F5C',
      accent: '#C9432C',
      'on-accent': '#FFFFFF',
      success: '#1D7348',
      'on-success': '#FFFFFF',
      warning: '#8A5A00',
      'on-warning': '#FFFFFF',
      danger: '#B3261E',
      'on-danger': '#FFFFFF',
      focus: '#C9432C',
      scrim: '#0B2A3C99',
      path: '#0E4C6E',
      'on-hero': '#FFFFFF',
    },
    gradients: {
      hero: 'linear-gradient(165deg, #0B3D5A 0%, #0E4C6E 45%, #286F94 100%)',
      ambient: 'linear-gradient(180deg, #F3F8FB 0%, #EAF4F9 60%, #DCEBF3 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF99 50%, #FFFFFF00 70%)',
    },
    shadows: {
      card: '0 1px 2px #0B2A3C14, 0 4px 16px #0B2A3C0F',
      raised: '0 8px 32px #0B2A3C24',
    },
    ambient: ['#0E4C6E', '#2F7EA6', '#8EC9F0', '#FFFFFF'],
  },
  dark: {
    colors: {
      background: '#071B27',
      surface: '#0D2636',
      'surface-raised': '#12303F',
      'surface-sunken': '#05141D',
      border: '#1D3D50',
      'border-strong': '#6A8EA3',
      text: '#E8F1F6',
      'text-muted': '#A2BACA',
      primary: '#8ACDEE',
      'on-primary': '#04202F',
      'primary-soft': '#123A50',
      'on-primary-soft': '#C3E5F6',
      accent: '#FF8166',
      'on-accent': '#2A0A04',
      success: '#62D6A0',
      'on-success': '#062014',
      warning: '#F2C14E',
      'on-warning': '#241A00',
      danger: '#FF8F80',
      'on-danger': '#2A0602',
      focus: '#FF8166',
      scrim: '#000000B3',
      path: '#8ACDEE',
      'on-hero': '#FFFFFF',
    },
    gradients: {
      hero: 'linear-gradient(165deg, #04121B 0%, #0E4C6E 60%, #1D5E80 100%)',
      ambient: 'linear-gradient(180deg, #071B27 0%, #0A2332 60%, #0E2C3E 100%)',
      sheen: 'linear-gradient(115deg, #FFFFFF00 30%, #FFFFFF14 50%, #FFFFFF00 70%)',
    },
    shadows: {
      card: '0 1px 2px #00000066, 0 4px 16px #00000040',
      raised: '0 8px 32px #00000080',
    },
    ambient: ['#2F7EA6', '#8ACDEE', '#1D5E80', '#E8F1F6'],
  },
  typography: {
    latin: {
      display: { family: 'DM Serif Display', fallback: 'Georgia, serif' },
      body: { family: 'DM Sans', fallback: 'system-ui, sans-serif' },
    },
    arabic: {
      display: { family: 'Readex Pro', fallback: 'system-ui, sans-serif' },
      body: { family: 'Readex Pro', fallback: 'system-ui, sans-serif' },
    },
  },
  shape: {
    radius: { card: '1.25rem', control: '0.875rem', pill: '999px' },
    cardStyle: 'raised',
  },
  texture: 'none',
  ambient: 'waves',
  celebration: { particles: ['bubble', 'sailboat'] },
  motion: 'floaty',
};
