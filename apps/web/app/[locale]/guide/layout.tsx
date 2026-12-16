import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { GuideChrome } from '@/components/guide/GuideChrome';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'guide' });
  return {
    title: { default: t('title'), template: `%s · ${t('title')}` },
    description: t('metaDescription'),
    // Not indexed until the product's name is settled (docs/10-open-questions.md, Q1).
    robots: { index: false, follow: false },
  };
}

/**
 * The guide (docs/plans/guide.md): public, no sign-in and no trip data, in the
 * Home theme. Every page of it is static.
 */
export default async function GuideLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <div className="relative min-h-dvh">
      <div aria-hidden className="app-backdrop" />
      <GuideChrome />
      {children}
    </div>
  );
}
