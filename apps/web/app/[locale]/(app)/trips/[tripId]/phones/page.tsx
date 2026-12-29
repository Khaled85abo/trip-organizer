import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SyncManager } from '@/components/moments/SyncManager';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'inSync' }))('title') };
}

/** Everyone's phones doing the same at once, for organizers (docs/plans/shared-moments.md, section 6). */
export default async function PhonesPage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <SyncManager tripId={tripId} />;
}
