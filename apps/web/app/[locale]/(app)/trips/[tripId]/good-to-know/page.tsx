import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GoodToKnow } from '@/components/prepared/GoodToKnow';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'goodToKnow' }))('title') };
}

/** The destination's money, customs and words (docs/plans/well-prepared.md, section 3). */
export default async function GoodToKnowPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <GoodToKnow tripId={tripId} />;
}
