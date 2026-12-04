import type { ModePreference } from '@trip-organizer/shared';

/**
 * A member's appearance preferences: colour mode and motion. Stored in cookies
 * so the server renders the right mode on the first paint (no flash).
 */
export type MotionPreference = 'system' | 'reduce';

export const MODE_COOKIE = 'to_mode';
export const MOTION_COOKIE = 'to_motion';
/** Development only: preview the app shell in a trip theme. */
export const PREVIEW_THEME_COOKIE = 'to_preview_theme';

export function parseMode(value: string | undefined): ModePreference {
  return value === 'light' || value === 'dark' ? value : 'auto';
}

export function parseMotion(value: string | undefined): MotionPreference {
  return value === 'reduce' ? 'reduce' : 'system';
}

export function cookieString(name: string, value: string): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}
