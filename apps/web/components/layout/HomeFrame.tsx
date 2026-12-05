import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { readAppearance } from '@/lib/appearance/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';
import { AppShell } from './AppShell';

/** Screens outside a trip use the neutral Home theme. Development can preview a trip theme here. */
export async function HomeFrame({ children }: { children: ReactNode }) {
  const session = await auth();
  const { mode, previewTheme } = await readAppearance();
  const shell = (
    <AppShell
      userName={session?.user?.name ?? session?.user?.email ?? ''}
      userEmail={session?.user?.email ?? null}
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
