import { setRequestLocale } from 'next-intl/server';
import { PackingScreen } from '@/components/packing/PackingList';

/** The packing list that knows the trip (docs/plans/day-companions.md, section 5). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <PackingScreen tripId={tripId} />;
}
