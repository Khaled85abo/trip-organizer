import { setRequestLocale } from 'next-intl/server';
import { AtHome } from '@/components/atHome/AtHome';

/** Who at home follows the member's journeys, and what they see (docs/plans/people-at-home.md). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <AtHome tripId={tripId} />;
}
