import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { InstallCard } from '@/components/pwa/InstallApp';
import { NewTripButton } from '@/components/trip/StartTrip';
import { TripList } from '@/components/trip/TripList';
import { isTripView } from '@/lib/trip/findTrips';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'trips' }))('title') };
}

export default async function TripsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  /** `?view=ended` opens on the ended trips (the list keeps it there as the member switches). */
  searchParams: Promise<{ view?: string }>;
}) {
  const { locale } = await params;
  const { view } = await searchParams;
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
        <TripList initialView={isTripView(view) ? view : undefined} />
      </div>
    </HomeFrame>
  );
}
