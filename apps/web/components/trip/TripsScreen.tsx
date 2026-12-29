import { getTranslations } from 'next-intl/server';
import { InstallCard } from '@/components/pwa/InstallApp';
import { searchQuery } from '@/lib/trip/findTrips';
import { NewTripButton } from './StartTrip';
import { TripList } from './TripList';

/** Home: the member's upcoming and current trips. `q` is a search brought from Old trips. */
export async function TripsScreen({ q }: { q?: string | string[] }) {
  const t = await getTranslations('trips');
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">{t('title')}</h1>
        <NewTripButton />
      </div>
      <InstallCard />
      {/* Keyed by the search, so following a link to this page with another one starts afresh. */}
      <TripList key={searchQuery(q)} view="upcoming" initialQuery={searchQuery(q)} />
    </div>
  );
}
