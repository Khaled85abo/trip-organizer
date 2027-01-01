import { getTranslations, setRequestLocale } from 'next-intl/server';
import { RollCall } from '@/components/prepared/RollCall';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'rollCall' }))('title') };
}

/** Who is here and who is missing (docs/plans/well-prepared.md, section 6). */
export default async function RollCallPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <RollCall tripId={tripId} />;
}
