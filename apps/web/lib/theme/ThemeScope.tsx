import type { CSSProperties, ReactNode } from 'react';
import {
  getTheme,
  tripAccentTokens,
  type ModePreference,
  type ThemeId,
} from '@trip-organizer/shared';
import { cx } from '@/lib/cx';
import { ThemeProvider } from './ThemeContext';
import { AmbientLayer } from './ambient/AmbientLayer';

/**
 * Applies a theme to everything inside it. `data-theme` and `data-mode` sit on
 * the same element so CSS variables resolve here, not at the page root.
 *
 * A trip's own accent (from its cover photo) is contrast-corrected for this
 * theme in both modes and handed to CSS as variables; globals.css picks the
 * pair for the active mode (`[data-trip-accent]`).
 */
export function ThemeScope({
  themeId,
  mode,
  accent,
  ambient = true,
  className,
  children,
}: {
  themeId: ThemeId;
  mode: ModePreference;
  accent?: string | null;
  ambient?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const tokens = tripAccentTokens(getTheme(themeId), accent);
  const style = tokens
    ? ({
        '--trip-accent-light': tokens.light.accent,
        '--trip-on-accent-light': tokens.light.onAccent,
        '--trip-accent-dark': tokens.dark.accent,
        '--trip-on-accent-dark': tokens.dark.onAccent,
      } as CSSProperties)
    : undefined;
  return (
    <div
      data-theme={themeId}
      data-mode={mode}
      data-trip-accent={tokens ? '' : undefined}
      style={style}
      className={cx('relative isolate bg-background text-text', className)}
    >
      <ThemeProvider themeId={themeId}>
        {ambient ? <AmbientLayer /> : null}
        {children}
      </ThemeProvider>
    </div>
  );
}
