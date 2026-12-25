import { getTranslations, setRequestLocale } from 'next-intl/server';
import { auth } from '@/auth';
import { AppMark } from '@/components/art/AppMark';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt, type ArtKind, type BubbleTone } from '@/components/art/ModuleArt';
import { Scenery } from '@/components/art/Scenery';
import { ForgetKeptData } from '@/components/pwa/ForgetKeptData';
import { Button } from '@/components/ui/Button';
import { Link, redirect } from '@/i18n/navigation';
import { getHappeningTripId } from '@/lib/parse/server';

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const session = await auth();
  if (session?.parseSessionToken) {
    // Signed in: straight to the trip happening today, on its current step (the
    // installed app starts here), or else the trip list.
    const live = session.user?.id
      ? await getHappeningTripId(session.user.id, session.parseSessionToken)
      : null;
    redirect({ href: live ? `/trips/${live}` : '/trips', locale });
  }
  const t = await getTranslations('landing');

  const pillars: { key: 'plan' | 'needs' | 'partners'; art: ArtKind; tone: BubbleTone }[] = [
    { key: 'plan', art: 'pin', tone: 'violet' },
    { key: 'needs', art: 'meal', tone: 'sunset' },
    { key: 'partners', art: 'ticket', tone: 'rose' },
  ];

  return (
    <main id="main" className="relative flex min-h-dvh flex-col">
      <ForgetKeptData />
      <div aria-hidden className="app-backdrop" />
      <section className="mx-auto flex w-full max-w-3xl flex-col items-start gap-5 px-6 pt-10 sm:pt-16">
        <p className="flex items-center gap-2.5 text-lg font-extrabold text-text">
          <AppMark className="size-11" />
          {(await getTranslations('app'))('name')}
        </p>
        <h1 className="max-w-xl text-5xl font-extrabold leading-[1.05] text-text sm:text-6xl">
          {t('title')}
        </h1>
        <p className="max-w-lg text-lg text-text-muted">{t('body')}</p>
        <Button asChild size="lg">
          <Link href="/sign-in">{t('signIn')}</Link>
        </Button>
      </section>
      <div
        aria-hidden
        className="pointer-events-none relative -z-10 -mt-6 h-52 overflow-hidden sm:-mt-16 sm:h-80"
      >
        <Scenery themeId="archipelago" className="absolute inset-0 size-full" />
      </div>
      <section className="mx-auto -mt-10 grid w-full max-w-3xl gap-4 px-6 pb-16 sm:-mt-16 sm:grid-cols-3">
        {pillars.map(({ key, art, tone }) => (
          <div
            key={key}
            className="card flex items-center gap-4 p-4 sm:flex-col sm:items-start sm:p-5"
          >
            <Bubble tone={tone} className="size-16">
              <ModuleArt kind={art} />
            </Bubble>
            <span className="font-semibold text-text">{t(`pillars.${key}`)}</span>
          </div>
        ))}
      </section>
    </main>
  );
}
