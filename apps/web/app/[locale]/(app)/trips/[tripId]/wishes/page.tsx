import { setRequestLocale } from 'next-intl/server';
import { WishCards } from '@/components/wishes/WishCards';

/** What members would love to do, before the plan is made (docs/plans/playful-planning.md, section 5). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <WishCards tripId={tripId} />;
}
