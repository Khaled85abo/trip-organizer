import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { VenuePageView } from '@/components/venue-view/VenuePageView';
import { readAppearance } from '@/lib/appearance/server';
import { loadVenueView } from '@/lib/venue/actions';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** A venue answers an organizer's question (docs/plans/well-prepared.md, section 4): no account. */
export default async function VenuePage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const { mode } = await readAppearance();
  const outcome = await loadVenueView(token);
  return <VenuePageView locale={locale} token={token} outcome={outcome} mode={mode} />;
}
