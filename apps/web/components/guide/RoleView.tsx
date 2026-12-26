import { getTranslations } from 'next-intl/server';
import { loadTopic } from '@/content/guide';
import { roleArt, sectionsOf, type GuideRole } from '@/lib/guide/topics';
import { Breadcrumbs } from './Breadcrumbs';
import { GuideHeader } from './GuideHeader';
import { TopicLink } from './TopicLink';

/** Everything the guide has for a role, in the order a trip goes. */
export async function RoleView({ role, locale }: { role: GuideRole; locale: string }) {
  const t = await getTranslations('guide');
  const sections = await Promise.all(
    sectionsOf(role).map(async ({ id, topics }) => ({
      id,
      topics: await Promise.all(
        topics.map(async (topic) => ({ topic, meta: (await loadTopic(locale, topic)).meta })),
      ),
    })),
  );
  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 pb-24 pt-4 sm:px-6">
      <Breadcrumbs trail={[{ href: '/guide', label: t('title') }]} />
      <GuideHeader
        scene={sections[0]!.topics[0]!.topic.scene}
        art={roleArt[role]}
        title={t(`roles.${role}.title`)}
        summary={t(`roles.${role}.body`)}
        large
      />
      {sections.map(({ id, topics }) => {
        const list = (
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {topics.map(({ topic, meta }) => (
              <li key={topic.slug}>
                <TopicLink topic={topic} title={meta.title} body={meta.summary} />
              </li>
            ))}
          </ul>
        );
        if (!id)
          return (
            <section key="topics" aria-label={t('topicsNav')} className="mt-8">
              {list}
            </section>
          );
        return (
          <section key={id} aria-labelledby={`part-${id}`} className="mt-9">
            <h2 id={`part-${id}`} className="px-1 text-xl font-extrabold text-text">
              {t(`sections.${id}`)}
            </h2>
            {list}
          </section>
        );
      })}
    </main>
  );
}
