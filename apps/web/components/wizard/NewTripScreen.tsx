import { getTranslations } from 'next-intl/server';
import { StartTripGate } from '@/components/trip/StartTrip';
import { CreateTripWizard } from './CreateTripWizard';

/** The way to a new trip: the wizard, for those who may start one. */
export async function NewTripScreen() {
  const t = await getTranslations('wizard');
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="font-display text-4xl">{t('title')}</h1>
      <StartTripGate>
        <CreateTripWizard />
      </StartTripGate>
    </div>
  );
}
