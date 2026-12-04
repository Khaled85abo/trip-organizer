import { setRequestLocale } from 'next-intl/server';
import { ActivityScreen } from '@/components/activity/ActivityScreen';

export default async function ActivityPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; activityId: string }>;
}) {
  const { locale, tripId, activityId } = await params;
  setRequestLocale(locale);
  return <ActivityScreen tripId={tripId} activityId={activityId} />;
}
