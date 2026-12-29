import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CapsuleScreen } from '@/components/moments/Capsule';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'capsule' }))('title') };
}

/** Notes to be read a year after the trip (docs/plans/shared-moments.md, section 7). */
export default async function CapsulePage({
  params,
}: {
  params: Promise<{ locale: string; tripId: string }>;
}) {
  const { locale, tripId } = await params;
  setRequestLocale(locale);
  return <CapsuleScreen tripId={tripId} />;
}
