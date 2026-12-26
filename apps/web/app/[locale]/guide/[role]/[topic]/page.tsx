import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { TopicView } from '@/components/guide/TopicView';
import { loadTopic } from '@/content/guide';
import { routing } from '@/i18n/routing';
import { allTopics, findTopic } from '@/lib/guide/topics';

type Params = Promise<{ locale: string; role: string; topic: string }>;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    allTopics().map(({ role, slug }) => ({ locale, role, topic: slug })),
  );
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, role, topic } = await params;
  const found = findTopic(role, topic);
  if (!found) return {};
  const { meta } = await loadTopic(locale, found);
  return { title: meta.title, description: meta.summary };
}

export default async function TopicPage({ params }: { params: Params }) {
  const { locale, role, topic } = await params;
  setRequestLocale(locale);
  const found = findTopic(role, topic);
  if (!found) notFound();
  return <TopicView topic={found} locale={locale} />;
}
