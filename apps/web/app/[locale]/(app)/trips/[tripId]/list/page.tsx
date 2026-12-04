import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ListView } from '@/components/timeline/ListView';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('list') };
}

export default async function ListPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <ListView tripId={tripId} />;
}
