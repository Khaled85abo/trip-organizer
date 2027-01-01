import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SeeAs } from '@/components/preview/SeeAs';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'preview' }))('title') };
}

/** An organizer looks at the trip as somebody else (docs/plans/close-at-hand.md, section 3). */
export default async function SeeAsPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <SeeAs tripId={tripId} />;
}
