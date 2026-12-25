import { setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { auth } from '@/auth';
import { KeepAhead } from '@/components/pwa/KeepAhead';
import { OfflineNavigation } from '@/components/pwa/OfflineNavigation';
import { redirect } from '@/i18n/navigation';
import { ParseSessionProvider } from '@/lib/parse/ParseSessionProvider';
import { QueryProvider } from '@/lib/parse/QueryProvider';

/** Everything behind sign-in. The server checks the session; the UI never decides access. */
export default async function SignedInLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await auth();
  if (!session?.parseSessionToken || !session.user?.id)
    return redirect({ href: '/sign-in', locale });

  return (
    <ParseSessionProvider
      session={{ sessionToken: session.parseSessionToken, userId: session.user.id }}
    >
      <QueryProvider>
        {/* What the phone keeps for trips in their window (docs/plans/offline.md). */}
        <KeepAhead />
        <OfflineNavigation />
        {children}
      </QueryProvider>
    </ParseSessionProvider>
  );
}
