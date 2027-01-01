import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Footprint } from '@/components/prepared/Footprint';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'footprint' }))('title') };
}

/** What the trip's travelling gives off, for organizers (docs/plans/well-prepared.md, section 2). */
export default async function FootprintPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Footprint tripId={tripId} />;
}
