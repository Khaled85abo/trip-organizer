import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { auth } from '@/auth';
import { InvitationView, type InvitationPreview } from '@/components/invite/InvitationView';
import { readAppearance } from '@/lib/appearance/server';
import { parseFunction } from '@/lib/parse/server';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** An invitation's page. Public, no member data; the token is the only key. */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const preview = valid
    ? ((await parseFunction<InvitationPreview>('getInvitationPreview', { token })).result ?? {
        status: 'invalid' as const,
      })
    : ({ status: 'invalid' } as InvitationPreview);
  const session = await auth();
  return (
    <InvitationView
      locale={locale}
      token={token}
      preview={preview}
      mode={mode}
      signedIn={Boolean(session?.parseSessionToken)}
    />
  );
}
