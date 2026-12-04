import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TripSettings } from '@/components/trip/TripSettingsForm';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('settings') };
}

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <TripSettings tripId={tripId} />;
}
