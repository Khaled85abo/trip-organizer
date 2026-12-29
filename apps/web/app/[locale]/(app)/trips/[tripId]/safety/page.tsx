import { setRequestLocale } from 'next-intl/server';
import { SafetyCheckScreen } from '@/components/safety/SafetyCheckScreen';

/** The safety check for organizers and guides (docs/plans/day-companions.md, section 6). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <SafetyCheckScreen tripId={tripId} />;
}
