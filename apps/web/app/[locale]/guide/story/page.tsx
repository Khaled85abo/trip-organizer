import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BookIndex } from '@/components/guide/BookIndex';
import { QuickVersion } from '@/components/guide/QuickVersion';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'guide' }))('books.story.subtitle') };
}

export default async function StoryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BookIndex book="story" locale={locale} before={<QuickVersion />} />;
}
