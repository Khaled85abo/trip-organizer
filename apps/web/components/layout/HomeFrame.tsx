import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { readAppearance } from '@/lib/appearance/server';
import { HomeShell } from './HomeShell';

/** The frame of the screens outside a trip, for the signed-in member. */
export async function HomeFrame({ children }: { children: ReactNode }) {
  const session = await auth();
  const { mode, previewTheme } = await readAppearance();
  return (
    <HomeShell
      user={{
        name: session?.user?.name ?? session?.user?.email ?? '',
        email: session?.user?.email ?? null,
      }}
      mode={mode}
      previewTheme={previewTheme}
    >
      {children}
    </HomeShell>
  );
}
