import { setRequestLocale } from 'next-intl/server';
import { ChapterView } from '@/components/guide/ChapterView';
import { loadChapter } from '@/content/guide';
import { chaptersOf } from '@/lib/guide/chapters';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const { meta } = await loadChapter(locale, 'group-guide', 'group-guide');
  return { title: meta.title, description: meta.tagline };
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ChapterView chapter={chaptersOf('group-guide')[0]!} locale={locale} />;
}
