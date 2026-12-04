import { CalendarCheck, HeartHandshake, Salad } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { auth } from '@/auth';
import { Button } from '@/components/ui/Button';
import { redirect } from '@/i18n/navigation';
import { signInWithKeycloak } from '@/lib/auth/actions';

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  if ((await auth())?.parseSessionToken) redirect({ href: '/trips', locale });
  const t = await getTranslations('landing');

  const pillars = [
    { key: 'plan', Icon: CalendarCheck },
    { key: 'needs', Icon: Salad },
    { key: 'partners', Icon: HeartHandshake },
  ] as const;

  return (
    <main id="main" className="flex min-h-dvh flex-col">
      <section className="bg-hero px-6 pb-24 pt-20 text-on-hero">
        <div className="mx-auto flex max-w-3xl flex-col items-start gap-6">
          <p className="font-display text-lg opacity-90">
            {(await getTranslations('app'))('name')}
          </p>
          <h1 className="font-display text-5xl leading-tight sm:text-6xl">{t('title')}</h1>
          <p className="max-w-xl text-lg opacity-90">{t('body')}</p>
          <form action={signInWithKeycloak.bind(null, `/${locale}/trips`)}>
            <Button type="submit" size="lg" variant="secondary">
              {t('signIn')}
            </Button>
          </form>
        </div>
      </section>
      <section className="mx-auto -mt-12 grid w-full max-w-3xl gap-4 px-6 sm:grid-cols-3">
        {pillars.map(({ key, Icon }) => (
          <div key={key} className="card flex items-center gap-3 p-4">
            <Icon aria-hidden className="size-6 shrink-0 text-primary" />
            <span className="font-medium">{t(`pillars.${key}`)}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
