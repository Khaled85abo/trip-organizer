import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ActivityReport } from '@/components/dashboard/ActivityReport';
import { isObjectId } from '@/lib/ids';

export default async function ReportPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; activityId: string }>;
}) {
  const { locale, tripId, activityId } = await params;
  if (!isObjectId(activityId)) notFound();
  setRequestLocale(locale);
  return <ActivityReport tripId={tripId} activityId={activityId} />;
}
