import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { TripsScreen } from '@/components/trip/TripsScreen';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'trips' }))('title') };
}

/** Home: the member's upcoming and current trips. Old ones have their own tab (`trips/past`). */
export default async function TripsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  /** `?q=`: a search brought from Old trips. */
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { locale } = await params;
  const { q } = await searchParams;
  setRequestLocale(locale);
  return (
    <HomeFrame>
      <TripsScreen q={q} />
    </HomeFrame>
  );
}
