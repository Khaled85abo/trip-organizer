import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { StartTripGate } from '@/components/trip/StartTrip';
import { CreateTripWizard } from '@/components/wizard/CreateTripWizard';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'wizard' }))('title') };
}

export default async function NewTripPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('wizard');
  return (
    <HomeFrame>
      <div className="mx-auto flex max-w-2xl flex-col gap-6">
        <h1 className="font-display text-4xl">{t('title')}</h1>
        <StartTripGate>
          <CreateTripWizard />
        </StartTripGate>
      </div>
    </HomeFrame>
  );
}
