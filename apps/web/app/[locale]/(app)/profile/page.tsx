import { getTranslations, setRequestLocale } from 'next-intl/server';
import { HomeFrame } from '@/components/layout/HomeFrame';
import { ProfileScreen } from '@/components/profile/ProfileScreen';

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
  return (
    <HomeFrame>
      <ProfileScreen returnTo={safeReturn(returnTo)} />
    </HomeFrame>
  );
}
