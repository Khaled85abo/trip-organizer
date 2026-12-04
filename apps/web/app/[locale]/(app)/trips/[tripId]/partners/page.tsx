import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PartnersManager } from '@/components/partners/PartnersManager';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('partners') };
}

export default async function PartnersPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <PartnersManager tripId={tripId} />;
}
