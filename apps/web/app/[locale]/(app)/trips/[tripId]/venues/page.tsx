import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Venues } from '@/components/prepared/Venues';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'venues' }))('title') };
}

/** One question to several venues, their answers side by side (docs/plans/well-prepared.md, section 4). */
export default async function VenuesPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Venues tripId={tripId} />;
}
