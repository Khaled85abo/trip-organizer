import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { ChapterView } from '@/components/guide/ChapterView';
import { loadChapter } from '@/content/guide';
import { chaptersOf, findChapter } from '@/lib/guide/chapters';
import { routing } from '@/i18n/routing';

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    chaptersOf('story').map((c) => ({ locale, slug: c.slug })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!findChapter('story', slug)) return {};
  const { meta } = await loadChapter(locale, 'story', slug);
  return { title: meta.title, description: meta.tagline };
}

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const chapter = findChapter('story', slug);
  if (!chapter) notFound();
  return <ChapterView chapter={chapter} locale={locale} />;
}
