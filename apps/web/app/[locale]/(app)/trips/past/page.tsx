import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { Anniversaries } from '@/components/moments/Anniversaries';
import { TripList } from '@/components/trip/TripList';
import { searchQuery } from '@/lib/trip/findTrips';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'trips' }))('old.title') };
}

/**
 * Old trips, a tab of the bottom bar outside trips: the trips that are over,
 * newest first, kept with their photos and videos. Home leads back to the
 * upcoming and current ones.
 */
export default async function OldTripsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  /** `?q=`: a search brought from Home. */
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { locale } = await params;
  const { q } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('trips');
  return (
    <HomeFrame>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-4xl">{t('old.title')}</h1>
          <p className="text-text-muted">{t('memoriesHint')}</p>
        </div>
        <Anniversaries />
        {/* Keyed by the search, so the bottom bar's Old trips (no search) starts afresh. */}
        <TripList key={searchQuery(q)} view="ended" initialQuery={searchQuery(q)} />
      </div>
    </HomeFrame>
  );
}
