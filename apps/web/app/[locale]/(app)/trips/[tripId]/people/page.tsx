import { getTranslations, setRequestLocale } from 'next-intl/server';
import { People } from '@/components/people/People';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('people') };
}

export default async function PeoplePage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <People tripId={tripId} />;
}
