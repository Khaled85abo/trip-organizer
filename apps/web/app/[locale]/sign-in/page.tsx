import { getTranslations, setRequestLocale } from 'next-intl/server';
import { auth } from '@/auth';
import { AppMark } from '@/components/art/AppMark';
import { Scenery } from '@/components/art/Scenery';
import { SignInForm } from '@/components/auth/SignInForm';
import { ForgetKeptData } from '@/components/pwa/ForgetKeptData';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { redirect } from '@/i18n/navigation';
import { signInWithKeycloak } from '@/lib/auth/actions';
import { keycloakEnabled } from '@/lib/auth/config';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'signIn' }))('title') };
}

/** Only a path on this site, in this locale: never an open redirect. */
function nextPath(locale: string, callbackUrl: string | undefined): string {
  const fallback = `/${locale}/trips`;
  if (!callbackUrl) return fallback;
  try {
    const url = new URL(callbackUrl, 'http://app.invalid');
    if (url.origin !== 'http://app.invalid' || !url.pathname.startsWith(`/${locale}/`))
      return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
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
  const { error, expired, callbackUrl } = await searchParams;
  const next = nextPath(locale, callbackUrl);
  if (!expired && (await auth())?.parseSessionToken) redirect({ href: '/trips', locale });
  const t = await getTranslations('signIn');

  return (
    <main id="main" className="relative grid min-h-dvh place-items-center px-4 py-10">
      <ForgetKeptData />
      <div aria-hidden className="app-backdrop" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[26rem] overflow-hidden"
      >
        <Scenery themeId="home" className="absolute inset-0 size-full" />
      </div>
      <div className="card flex w-full max-w-sm flex-col items-center gap-5 p-8 text-center shadow-raised">
        <AppMark className="size-16" />
        {error || expired ? (
          <Notice tone="danger" className="w-full text-start">
            {expired ? t('expired') : t('error')}
          </Notice>
        ) : null}
        <SignInForm locale={locale} next={next} />
        {keycloakEnabled() ? (
          <form action={signInWithKeycloak.bind(null, next)} className="w-full">
            <Button type="submit" variant="ghost" className="w-full">
              {t('keycloak')}
            </Button>
          </form>
        ) : null}
      </div>
    </main>
  );
}
