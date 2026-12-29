import { ArrowRight } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Bubble } from '@/components/art/Bubble';
import { artTone } from '@/components/art/kinds';
import { ModuleArt } from '@/components/art/ModuleArt';
import { GuideHeader } from '@/components/guide/GuideHeader';
import { GuideSearch } from '@/components/guide/GuideSearch';
import { guideComponents } from '@/components/guide/mdx';
import { TopicLink } from '@/components/guide/TopicLink';
import { loadTopic } from '@/content/guide';
import { Link } from '@/i18n/navigation';
import { readTopic, textOf } from '@/lib/guide/content';
import { wordsOf } from '@/lib/guide/search';
import {
  allTopics,
  commonTasks,
  guideRoles,
  roleArt,
  topicByKey,
  topicHref,
  topicsOf,
} from '@/lib/guide/topics';

/** The guide's start (docs/plans/guide.md, 2): search, choose a role, or take a common task. */
export default async function GuideHub({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('guide');
  const app = (await getTranslations()) as unknown as (key: string) => string;

  const entries = await Promise.all(
    allTopics().map(async (topic) => {
      const loaded = await loadTopic(locale, topic);
      const { headings, body } = readTopic(loaded, guideComponents);
      return {
        href: topicHref(topic),
        role: t(`roles.${topic.role}.title`),
        title: loaded.meta.title,
        summary: loaded.meta.summary,
        headings,
        words: wordsOf(textOf(body, app)),
      };
    }),
  );
  const byHref = new Map(entries.map((entry) => [entry.href, entry]));

  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-24 pt-4 sm:px-6">
      <GuideHeader
        scene={{ weather: 'clear', light: 'day', season: 'summer', temp: 20, glow: true }}
        title={t('title')}
        summary={t('tagline')}
        large
      />
      <GuideSearch entries={entries} />

      <section aria-labelledby="roles" className="mt-9">
        <h2 id="roles" className="px-1 text-xl font-extrabold text-text">
          {t('chooseRole')}
        </h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {guideRoles.map((role) => (
            <li key={role}>
              <Link
                href={`/guide/${role}`}
                className="card group flex h-full items-center gap-4 p-5 hover:shadow-raised"
              >
                <Bubble tone={artTone(roleArt[role])} className="size-16 shrink-0">
                  <ModuleArt kind={roleArt[role]} />
                </Bubble>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-lg font-extrabold leading-snug text-text">
                    {t(`roles.${role}.title`)}
                  </span>
                  <span className="text-sm leading-snug text-text-muted">
                    {t(`roles.${role}.body`)}
                  </span>
                  <span className="text-xs font-bold text-primary">
                    {t('topicCount', { count: topicsOf(role).length })}
                  </span>
                </span>
                <ArrowRight
                  aria-hidden
                  className="size-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="common" className="mt-9">
        <h2 id="common" className="px-1 text-xl font-extrabold text-text">
          {t('common')}
        </h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {commonTasks.map((key) => {
            const topic = topicByKey(key);
            const entry = byHref.get(topicHref(topic))!;
            return (
              <li key={key}>
                <TopicLink topic={topic} title={entry.title} body={entry.summary} />
              </li>
            );
          })}
        </ul>
      </section>

      <p className="mt-9 px-1 text-sm text-text-muted">{t('exampleNote')}</p>
    </main>
  );
}
