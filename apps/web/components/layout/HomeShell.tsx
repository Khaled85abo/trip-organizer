import type { ReactNode } from 'react';
import type { ModePreference, ThemeId } from '@trip-organizer/shared';
import { ThemeScope } from '@/lib/theme/ThemeScope';
import { AppShell } from './AppShell';

/**
 * Screens outside a trip use the neutral Home theme. Development can preview a
 * trip theme here. It reads nothing itself: `HomeFrame` gives it the signed-in
 * member, and the guide's live screens (docs/plans/guide-live-screens.md) a
 * recorded one.
 */
export function HomeShell({
  user,
  mode,
  previewTheme = null,
  children,
}: {
  user: { name: string; email: string | null };
  mode: ModePreference;
  previewTheme?: ThemeId | null;
  children: ReactNode;
}) {
  const shell = (
    <AppShell
      userName={user.name}
      userEmail={user.email}
      previewTheme={previewTheme}
      nav={{ kind: 'home' }}
      themeId={previewTheme ?? 'home'}
    >
      {children}
    </AppShell>
  );
  return previewTheme && previewTheme !== 'home' ? (
    <ThemeScope themeId={previewTheme} mode={mode} className="min-h-dvh">
      {shell}
    </ThemeScope>
  ) : (
    shell
  );
}
