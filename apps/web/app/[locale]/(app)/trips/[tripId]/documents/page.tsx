import { getTranslations, setRequestLocale } from 'next-intl/server';
import { DocumentsVault } from '@/components/documents/DocumentsVault';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tripNav' }))('documents') };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <DocumentsVault tripId={tripId} />;
}
