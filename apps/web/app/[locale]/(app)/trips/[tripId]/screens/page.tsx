import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ScreensManager } from '@/components/bigScreen/ScreensManager';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'screens' }))('title') };
}

/** The trip's TVs and projectors, for organizers (docs/plans/shared-moments.md, section 5). */
export default async function ScreensPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <ScreensManager tripId={tripId} />;
}
