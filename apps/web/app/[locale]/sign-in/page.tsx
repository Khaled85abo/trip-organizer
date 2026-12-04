import { Compass } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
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
    <main id="main" className="grid min-h-dvh place-items-center bg-hero px-4">
      <div className="card flex w-full max-w-sm flex-col items-center gap-5 bg-surface-raised p-8 text-center shadow-raised">
        <Compass aria-hidden className="size-10 text-primary" strokeWidth={1.5} />
        <h1 className="font-display text-3xl">{t('title')}</h1>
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
