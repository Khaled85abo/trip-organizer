import { ArrowLeft, ArrowRight, ChevronRight, MapPin } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';
import { loadTopic } from '@/content/guide';
import { Link } from '@/i18n/navigation';
import { readTopic, type GuideHeading } from '@/lib/guide/content';
import {
  guideUpdated,
  sectionsOf,
  topicByKey,
  topicHref,
  topicsOf,
  type GuideTopic,
} from '@/lib/guide/topics';
import { cx } from '@/lib/cx';
import { Breadcrumbs } from './Breadcrumbs';
import { GuideHeader } from './GuideHeader';
import { guideComponents } from './mdx';
import { TopicLink } from './TopicLink';

/**
 * One topic of the guide (docs/plans/guide.md, 3): what it answers, where the
 * app has it, the steps on the real screens, and what to read next. On a wide
 * screen the role's other topics stay beside it, and the page's own parts.
 */
export async function TopicView({ topic, locale }: { topic: GuideTopic; locale: string }) {
  const t = await getTranslations('guide');
  const format = await getFormatter();
  const loaded = await loadTopic(locale, topic);
  const { headings, body } = readTopic(loaded, guideComponents);
  const all = topicsOf(topic.role);
  const index = all.indexOf(topic);
  const withMeta = async (other: GuideTopic | undefined) =>
    other ? { topic: other, meta: (await loadTopic(locale, other)).meta } : null;
  const [previous, next] = await Promise.all([withMeta(all[index - 1]), withMeta(all[index + 1])]);
  const related = await Promise.all(
    (topic.related ?? []).map(async (key) => (await withMeta(topicByKey(key)))!),
  );

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-x-10 px-4 pb-24 pt-4 sm:px-6 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,46rem)_minmax(0,1fr)]">
      <TopicsNav topic={topic} locale={locale} />

      <main id="main" className="mx-auto w-full min-w-0 max-w-[46rem]">
        <Breadcrumbs
          trail={[
            { href: '/guide', label: t('title') },
            { href: `/guide/${topic.role}`, label: t(`roles.${topic.role}.title`) },
          ]}
        />
        <article>
          <GuideHeader
            scene={topic.scene}
            art={topic.art}
            title={loaded.meta.title}
            summary={loaded.meta.summary}
          />
          {topic.where ? <Where path={topic.where} /> : null}
          {headings.length > 1 ? (
            <OnThisPage headings={headings} className="card mt-4 p-4 xl:hidden" />
          ) : null}
          <div className="guide-prose mt-6">{body}</div>
        </article>

        {related.length ? (
          <section aria-labelledby="related" className="guide-no-print mt-12">
            <h2 id="related" className="px-1 text-xl font-extrabold text-text">
              {t('related')}
            </h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map(({ topic: other, meta }) => (
                <li key={topicHref(other)}>
                  <TopicLink
                    topic={other}
                    title={meta.title}
                    body={other.role === topic.role ? meta.summary : t(`roles.${other.role}.title`)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <nav
          aria-label={t(`roles.${topic.role}.title`)}
          className="guide-no-print mt-10 grid gap-x-3 gap-y-5 border-t border-border/70 pt-6 sm:grid-cols-2"
        >
          {previous ? (
            <Step
              href={topicHref(previous.topic)}
              label={t('previous')}
              title={previous.meta.title}
            >
              <ArrowLeft aria-hidden className="size-5 shrink-0 rtl:rotate-180" />
            </Step>
          ) : (
            <span className="hidden sm:block" />
          )}
          {next ? (
            <Step href={topicHref(next.topic)} label={t('next')} title={next.meta.title} end>
              <ArrowRight aria-hidden className="size-5 shrink-0 rtl:rotate-180" />
            </Step>
          ) : null}
        </nav>
        <p className="mt-8 px-1 text-sm text-text-muted">
          {t('updated', {
            date: format.dateTime(new Date(`${guideUpdated}T12:00:00Z`), {
              dateStyle: 'long',
              timeZone: 'UTC',
            }),
          })}
        </p>
      </main>

      {headings.length > 1 ? (
        <aside className="guide-no-print hidden xl:block">
          <OnThisPage headings={headings} className="sticky top-6 max-w-56" />
        </aside>
      ) : null}
    </div>
  );
}

function Step({
  href,
  label,
  title,
  end = false,
  children,
}: {
  href: string;
  label: string;
  title: string;
  end?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cx(
        'group flex items-center gap-3 rounded-2xl text-primary',
        end && 'flex-row-reverse text-end sm:col-start-2',
      )}
    >
      {children}
      <span className="flex min-w-0 flex-col">
        <span className="text-sm text-text-muted">{label}</span>
        <span className="font-extrabold leading-snug group-hover:underline">{title}</span>
      </span>
    </Link>
  );
}

/** Where the app has it, in the app's own words: Settings › Packing list. */
async function Where({ path }: { path: readonly string[] }) {
  const t = await getTranslations('guide');
  const app = (await getTranslations()) as unknown as (key: string) => string;
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-sm text-text-muted">
      <MapPin aria-hidden className="size-4 shrink-0 text-primary" />
      <span>{t('whereToFind')}</span>
      <span className="flex flex-wrap items-center gap-1">
        {path.map((key, i) => (
          <span key={key} className="flex items-center gap-1">
            {i > 0 ? (
              <ChevronRight aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
            ) : null}
            <span className="rounded-pill bg-primary/10 px-2.5 py-0.5 font-bold text-text">
              {app(key)}
            </span>
          </span>
        ))}
      </span>
    </p>
  );
}

async function OnThisPage({
  headings,
  className,
}: {
  headings: GuideHeading[];
  className?: string;
}) {
  const t = await getTranslations('guide');
  return (
    <nav aria-label={t('onThisPage')} className={cx('guide-no-print', className)}>
      <p className="text-sm font-extrabold text-text">{t('onThisPage')}</p>
      <ul className="mt-1.5 flex flex-col">
        {headings.map(({ id, text }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="flex min-h-8 items-center py-1 text-sm font-semibold leading-snug text-primary hover:underline"
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The role's other topics, beside the page on a wide screen. */
async function TopicsNav({ topic, locale }: { topic: GuideTopic; locale: string }) {
  const t = await getTranslations('guide');
  const sections = await Promise.all(
    sectionsOf(topic.role).map(async ({ id, topics }) => ({
      id,
      topics: await Promise.all(
        topics.map(async (other) => ({
          other,
          title: (await loadTopic(locale, other)).meta.title,
        })),
      ),
    })),
  );
  return (
    <nav aria-label={t('topicsNav')} className="guide-no-print hidden lg:block">
      <div className="sticky top-6 -me-3 flex max-h-[calc(100dvh-3rem)] flex-col gap-5 overflow-y-auto pb-6 pe-3">
        {sections.map(({ id, topics }) => (
          <div key={id ?? 'topics'}>
            <p className="px-3 text-sm font-extrabold text-text">
              {id ? t(`sections.${id}`) : t(`roles.${topic.role}.title`)}
            </p>
            <ul className="mt-1 flex flex-col">
              {topics.map(({ other, title }) => (
                <li key={other.slug}>
                  <Link
                    href={topicHref(other)}
                    aria-current={other === topic ? 'page' : undefined}
                    className={cx(
                      'flex min-h-8 items-center rounded-xl px-3 py-1.5 text-sm leading-snug',
                      other === topic
                        ? 'bg-primary/12 font-extrabold text-primary'
                        : 'text-text-muted hover:bg-primary/8 hover:text-text',
                    )}
                  >
                    {title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
