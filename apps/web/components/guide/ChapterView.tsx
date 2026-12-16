import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { guideComponents } from '@/components/guide/mdx';
import { loadChapter } from '@/content/guide';
import { Link } from '@/i18n/navigation';
import { chapterHref, chaptersOf, type GuideChapter } from '@/lib/guide/chapters';
import { cx } from '@/lib/cx';
import { ChapterSwipe } from './ChapterSwipe';
import { GuideHeader } from './GuideHeader';

/**
 * One chapter of the guide (docs/plans/guide.md, 3.1): its painted scene with
 * the title, the words with their screens, and the way on. Chapters of the
 * story and the organizer's steps can be swiped.
 */
export async function ChapterView({ chapter, locale }: { chapter: GuideChapter; locale: string }) {
  const t = await getTranslations('guide');
  const { default: Content, meta } = await loadChapter(locale, chapter.book, chapter.slug);
  const all = chaptersOf(chapter.book);
  const index = all.indexOf(chapter);
  const previous = index > 0 ? all[index - 1]! : null;
  const next = index < all.length - 1 ? all[index + 1]! : null;
  const nextMeta = next ? (await loadChapter(locale, next.book, next.slug)).meta : null;
  const counted = all.length > 1;
  const bookHref = `/guide/${chapter.book}`;

  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 sm:px-6">
      {counted ? (
        <nav
          aria-label={t(`books.${chapter.book}.title`)}
          className="guide-no-print mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
        >
          <Link
            href={bookHref}
            className="flex items-center gap-1.5 text-sm font-bold text-primary hover:underline"
          >
            <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
            {t(`books.${chapter.book}.short`)}
          </Link>
          {/* On a narrow phone the whole row moves under the back link, rather than wrapping. */}
          <ol className="flex flex-nowrap items-center">
            {all.map((c, i) => (
              <li key={c.slug}>
                {/* A 24 px target (WCAG 2.2) around a small dot. */}
                <Link
                  href={chapterHref(c)}
                  aria-label={t(chapter.book === 'story' ? 'chapterOf' : 'stepOf', {
                    n: i + 1,
                    total: all.length,
                  })}
                  aria-current={c === chapter ? 'page' : undefined}
                  className="group grid size-6 place-items-center rounded-full"
                >
                  <span
                    aria-hidden
                    className={cx(
                      'block rounded-full transition-all',
                      c === chapter
                        ? 'size-3 bg-primary'
                        : 'size-2 bg-text-muted/35 group-hover:bg-primary/60',
                    )}
                  />
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}

      <ChapterSwipe
        previous={previous ? chapterHref(previous) : null}
        next={next ? chapterHref(next) : null}
      >
        <article>
          <GuideHeader
            scene={chapter.scene}
            art={chapter.art}
            eyebrow={
              <>
                {counted ? (
                  <span>
                    {t(chapter.book === 'story' ? 'chapterOf' : 'stepOf', {
                      n: index + 1,
                      total: all.length,
                    })}
                  </span>
                ) : null}
                <span className="flex items-center gap-1 normal-case tracking-normal">
                  <Clock aria-hidden className="size-3.5" />
                  {t('minutes', { n: chapter.minutes })}
                </span>
              </>
            }
            title={meta.title}
            tagline={meta.tagline}
          />

          <div className="guide-prose mt-6">
            <Content components={guideComponents} />
          </div>
        </article>
      </ChapterSwipe>

      {counted ? (
        <nav aria-label={t('more')} className="guide-no-print mt-10 flex flex-col gap-3">
          {next && nextMeta ? (
            <Link
              href={chapterHref(next)}
              className="card group flex items-center gap-4 p-4 hover:shadow-raised"
            >
              <Bubble tone={artTone(next.art)} className="size-14 shrink-0">
                <ModuleArt kind={next.art} />
              </Bubble>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
                  {t('next')}
                </span>
                <span className="text-lg font-extrabold text-text">{nextMeta.title}</span>
              </span>
              <ArrowRight
                aria-hidden
                className="size-5 text-primary transition-transform group-hover:translate-x-1 rtl:rotate-180"
              />
            </Link>
          ) : (
            <Link
              href={bookHref}
              className="card flex items-center gap-3 p-4 font-bold text-primary"
            >
              {t(`books.${chapter.book}.end`)}
            </Link>
          )}
          {previous ? (
            <Link
              href={chapterHref(previous)}
              className="flex items-center gap-1.5 self-start text-sm font-bold text-text-muted hover:text-text"
            >
              <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
              {t('previous')}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </main>
  );
}
