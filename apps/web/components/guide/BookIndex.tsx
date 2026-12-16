import { ArrowRight, Clock } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { loadChapter } from '@/content/guide';
import { Link } from '@/i18n/navigation';
import { chapterHref, chaptersOf, type GuideBook } from '@/lib/guide/chapters';
import { GuideHeader } from './GuideHeader';

/** A book's contents: its painted cover and its chapters, each with a picture and a line. */
export async function BookIndex({
  book,
  locale,
  before,
}: {
  book: Extract<GuideBook, 'story' | 'organizer'>;
  locale: string;
  before?: React.ReactNode;
}) {
  const t = await getTranslations('guide');
  const chapters = chaptersOf(book);
  const metas = await Promise.all(
    chapters.map(async (c) => (await loadChapter(locale, c.book, c.slug)).meta),
  );
  const minutes = chapters.reduce((sum, c) => sum + c.minutes, 0);
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 sm:px-6">
      <GuideHeader
        scene={chapters[0]!.scene}
        eyebrow={t(`books.${book}.title`)}
        title={t(`books.${book}.subtitle`)}
        tagline={t(`books.${book}.body`)}
        large
      />
      {before}
      <ol className="mt-8 flex flex-col gap-3">
        {chapters.map((chapter, i) => (
          <li key={chapter.slug}>
            <Link
              href={chapterHref(chapter)}
              className="card group flex items-center gap-4 p-4 hover:shadow-raised"
            >
              <Bubble tone={artTone(chapter.art)} className="size-14 shrink-0 sm:size-16">
                <ModuleArt kind={chapter.art} />
              </Bubble>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
                  {t(book === 'story' ? 'chapterOf' : 'stepOf', {
                    n: i + 1,
                    total: chapters.length,
                  })}
                </span>
                <span className="text-lg font-extrabold leading-snug text-text">
                  {metas[i]!.title}
                </span>
                <span className="text-sm text-text-muted">{metas[i]!.tagline}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs text-text-muted">
                <Clock aria-hidden className="size-3.5" />
                {t('minutes', { n: chapter.minutes })}
              </span>
              <ArrowRight
                aria-hidden
                className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 rtl:rotate-180"
              />
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-4 px-1 text-sm text-text-muted">
        {t(`books.${book}.meta`, { count: chapters.length, minutes })}
      </p>
    </main>
  );
}
