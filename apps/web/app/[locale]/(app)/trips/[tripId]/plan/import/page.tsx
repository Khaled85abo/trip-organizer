import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BookingImport } from '@/components/prepared/BookingImport';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'bookings' }))('title') };
}

/** Bookings out of the organizer's own files (docs/plans/well-prepared.md, section 5). */
export default async function ImportPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <BookingImport tripId={tripId} />;
}
