import { getTranslations } from 'next-intl/server';
import { LifetimePassport } from '@/components/passport/LifetimePassport';
import { TravelProfileForm } from './TravelProfileForm';

/** The member's travel profile: needs, contacts, and the passport of all their trips. */
export async function ProfileScreen({ returnTo }: { returnTo?: string }) {
  const t = await getTranslations('profile');
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl">{t('title')}</h1>
        <p className="mt-2 text-text-muted">{t('intro')}</p>
      </div>
      <TravelProfileForm returnTo={returnTo} />
      <LifetimePassport />
    </div>
  );
}
