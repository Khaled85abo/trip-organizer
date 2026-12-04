import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Dashboard } from '@/components/dashboard/Dashboard';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('dashboard') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Dashboard tripId={tripId} />;
}
