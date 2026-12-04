import 'server-only';
import { cookies } from 'next/headers';
import { isThemeId, type ThemeId } from '@trip-organizer/shared';
import { isDev } from '@/lib/env';
import {
  MODE_COOKIE,
  MOTION_COOKIE,
  parseMode,
  parseMotion,
  PREVIEW_THEME_COOKIE,
} from './preferences';

export async function readAppearance() {
  const jar = await cookies();
  const preview = jar.get(PREVIEW_THEME_COOKIE)?.value;
  return {
    mode: parseMode(jar.get(MODE_COOKIE)?.value),
    motion: parseMotion(jar.get(MOTION_COOKIE)?.value),
    previewTheme: isDev && isThemeId(preview) ? (preview as ThemeId) : null,
  };
}
