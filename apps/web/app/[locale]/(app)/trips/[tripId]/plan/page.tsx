import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { PlanScreen } from '@/components/plan/PlanScreen';
import { parsePlannerStyle, PLANNER_COOKIE } from '@/lib/plan/plannerStyle';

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
  const style = parsePlannerStyle((await cookies()).get(PLANNER_COOKIE)?.value);
  return <PlanScreen tripId={tripId} initialStyle={style} />;
}
