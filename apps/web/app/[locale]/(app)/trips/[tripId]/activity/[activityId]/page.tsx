import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ActivityScreen } from '@/components/activity/ActivityScreen';
import { isObjectId } from '@/lib/ids';

export default async function ActivityPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; activityId: string }>;
}) {
  const { locale, tripId, activityId } = await params;
  if (!isObjectId(activityId)) notFound();
  setRequestLocale(locale);
  return <ActivityScreen tripId={tripId} activityId={activityId} />;
}
