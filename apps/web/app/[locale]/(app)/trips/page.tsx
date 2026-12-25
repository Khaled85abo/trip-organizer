import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { InstallCard } from '@/components/pwa/InstallApp';
import { NewTripButton } from '@/components/trip/StartTrip';
import { TripList } from '@/components/trip/TripList';
import { searchQuery } from '@/lib/trip/findTrips';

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
  const t = await getTranslations('trips');
  return (
    <HomeFrame>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-4xl">{t('title')}</h1>
          <NewTripButton />
        </div>
        <InstallCard />
        {/* Keyed by the search, so following a link to this page with another one starts afresh. */}
        <TripList key={searchQuery(q)} view="upcoming" initialQuery={searchQuery(q)} />
      </div>
    </HomeFrame>
  );
}
