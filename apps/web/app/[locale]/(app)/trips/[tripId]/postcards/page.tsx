import { setRequestLocale } from 'next-intl/server';
import { MyPostcardsScreen } from '@/components/postcards/MyPostcards';

/** The postcards a member sent from the trip (docs/plans/day-companions.md, section 9). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <MyPostcardsScreen tripId={tripId} />;
}
