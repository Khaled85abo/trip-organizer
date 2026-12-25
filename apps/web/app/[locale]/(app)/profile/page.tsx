import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { LifetimePassport } from '@/components/passport/LifetimePassport';
import { TravelProfileForm } from '@/components/profile/TravelProfileForm';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'profile' }))('title') };
}

/** Only same-site paths inside the app may be returned to. */
const safeReturn = (path?: string) =>
  path && /^\/trips\/[A-Za-z0-9]{1,32}(\/[a-z]+)?$/.test(path) ? path : undefined;

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { locale } = await params;
  const { returnTo } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('profile');
  return (
    <HomeFrame>
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div>
          <h1 className="font-display text-4xl">{t('title')}</h1>
          <p className="mt-2 text-text-muted">{t('intro')}</p>
        </div>
        <TravelProfileForm returnTo={safeReturn(returnTo)} />
        <LifetimePassport />
      </div>
    </HomeFrame>
  );
}
