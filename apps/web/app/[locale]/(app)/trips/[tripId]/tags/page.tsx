import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Tags } from '@/components/prepared/Tags';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'tags' }))('title') };
}

/** Badges, wristbands and luggage tags to print (docs/plans/well-prepared.md, section 6). */
export default async function TagsPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <Tags tripId={tripId} />;
}
