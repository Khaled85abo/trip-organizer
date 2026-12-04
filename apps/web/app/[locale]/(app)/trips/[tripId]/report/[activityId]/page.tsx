import { setRequestLocale } from 'next-intl/server';
import { ActivityReport } from '@/components/dashboard/ActivityReport';

export default async function ReportPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string; activityId: string }>;
}) {
  const { locale, tripId, activityId } = await params;
  setRequestLocale(locale);
  return <ActivityReport tripId={tripId} activityId={activityId} />;
}
