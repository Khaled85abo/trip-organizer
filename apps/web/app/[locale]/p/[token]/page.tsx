import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { PartnerPageView } from '@/components/partner-view/PartnerPageView';
import { readAppearance } from '@/lib/appearance/server';
import { loadPartnerView } from '@/lib/partner/actions';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** A partner's page (ADR-0004): no account, a scoped and expiring link. */
export default async function PartnerPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const outcome = await loadPartnerView(token);
  return <PartnerPageView locale={locale} token={token} outcome={outcome} mode={mode} />;
}
