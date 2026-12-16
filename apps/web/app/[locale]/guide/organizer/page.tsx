import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BookIndex } from '@/components/guide/BookIndex';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return {
    title: (await getTranslations({ locale, namespace: 'guide' }))('books.organizer.subtitle'),
  };
}

export default async function OrganizerPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <BookIndex book="organizer" locale={locale} />;
}
