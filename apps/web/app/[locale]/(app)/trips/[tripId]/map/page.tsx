import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { MapScreen } from '@/components/map/MapScreen';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('map') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return (
    <Suspense>
      <MapScreen tripId={tripId} />
    </Suspense>
  );
}
