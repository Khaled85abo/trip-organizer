import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AppMark } from '@/components/art/AppMark';
import { Scenery } from '@/components/art/Scenery';
import { Button } from '@/components/ui/Button';
import { signInWithKeycloak } from '@/lib/auth/actions';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'signIn' }))('title') };
}

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; expired?: string; callbackUrl?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { error, expired } = await searchParams;
  const t = await getTranslations('signIn');

  return (
    <main id="main" className="relative grid min-h-dvh place-items-center px-4 py-10">
      <div aria-hidden className="app-backdrop" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[26rem] overflow-hidden"
      >
        <Scenery themeId="home" className="absolute inset-0 size-full" />
      </div>
      <div className="card flex w-full max-w-sm flex-col items-center gap-5 p-8 text-center shadow-raised">
        <AppMark className="size-16" />
        <h1 className="text-3xl font-extrabold">{t('title')}</h1>
        <p className="text-text-muted">{t('body')}</p>
        {error || expired ? (
          <p
            role="alert"
            className="w-full rounded-control bg-surface-sunken p-3 text-sm text-danger"
          >
            {expired ? t('expired') : t('error')}
          </p>
        ) : null}
        <form action={signInWithKeycloak.bind(null, `/${locale}/trips`)} className="w-full">
          <Button type="submit" size="lg" className="w-full">
            {t('continue')}
          </Button>
        </form>
      </div>
    </main>
  );
}
