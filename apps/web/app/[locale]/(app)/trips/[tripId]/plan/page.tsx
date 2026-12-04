import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TimelineBuilder } from '@/components/plan/TimelineBuilder';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('plan') };
}

export default async function PlanPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <TimelineBuilder tripId={tripId} />;
}
