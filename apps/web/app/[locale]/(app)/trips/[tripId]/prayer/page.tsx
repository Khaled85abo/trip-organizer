import { setRequestLocale } from 'next-intl/server';
import { PrayerTimesScreen } from '@/components/prayer/PrayerTimes';

/** Prayer times, worked out on the phone (docs/plans/shared-moments.md, section 4). */
export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <PrayerTimesScreen tripId={tripId} />;
}
