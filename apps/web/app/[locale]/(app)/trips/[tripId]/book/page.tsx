import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TripBook } from '@/components/book/TripBook';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'book' }))('title') };
}

/** The trip book, to read and to print (docs/plans/well-prepared.md, section 7). */
export default async function TripBookPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <TripBook tripId={tripId} />;
}
