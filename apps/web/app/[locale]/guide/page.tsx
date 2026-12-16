import { ArrowRight } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone, type ArtKind } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { GuideHeader } from '@/components/guide/GuideHeader';
import { Link } from '@/i18n/navigation';
import { chaptersOf, type GuideBook } from '@/lib/guide/chapters';

/** The guide's start (plan 2): who are you on this trip, and the way in for each. */
export default async function GuideHub({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('guide');
  const ways: { book: GuideBook; art: ArtKind; href: string }[] = [
    { book: 'story', art: 'sailboat', href: '/guide/story' },
    { book: 'organizer', art: 'calendar', href: '/guide/organizer' },
    { book: 'group-guide', art: 'binoculars', href: '/guide/group-guide' },
    { book: 'partner', art: 'cloche', href: '/guide/partner' },
  ];
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 sm:px-6">
      <GuideHeader
        scene={{ weather: 'clear', light: 'day', season: 'summer', temp: 20, glow: true }}
        title={t('title')}
        tagline={t('tagline')}
        large
      />
      <h2 className="mt-10 px-1 text-2xl font-extrabold text-text">{t('who')}</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {ways.map(({ book, art, href }) => {
          const chapters = chaptersOf(book);
          const minutes = chapters.reduce((sum, c) => sum + c.minutes, 0);
          return (
            <li key={book}>
              <Link
                href={href}
                className="card group flex h-full items-start gap-4 p-5 hover:shadow-raised"
              >
                <Bubble tone={artTone(art)} className="size-16 shrink-0">
                  <ModuleArt kind={art} />
                </Bubble>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-lg font-extrabold leading-snug text-text">
                    {t(`books.${book}.title`)}
                  </span>
                  <span className="font-bold text-primary">{t(`books.${book}.subtitle`)}</span>
                  <span className="text-sm text-text-muted">{t(`books.${book}.body`)}</span>
                  <span className="text-xs text-text-muted">
                    {t(`books.${book}.meta`, { count: chapters.length, minutes })}
                  </span>
                </span>
                <ArrowRight
                  aria-hidden
                  className="mt-1 size-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 rtl:rotate-180"
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
