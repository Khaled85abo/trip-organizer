import { Plus } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { InstallCard } from '@/components/pwa/InstallApp';
import { TripList } from '@/components/trip/TripList';
import { Button } from '@/components/ui/Button';
import { Link } from '@/i18n/navigation';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'trips' }))('title') };
}

export default async function TripsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('trips');
  return (
    <HomeFrame>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-4xl">{t('title')}</h1>
          <Button asChild>
            <Link href="/trips/new">
              <Plus aria-hidden className="size-4" />
              {t('new')}
            </Link>
          </Button>
        </div>
        <InstallCard />
        <TripList />
      </div>
    </HomeFrame>
  );
}
