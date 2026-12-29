import type { Viewport } from 'next';
import { hasLocale } from 'next-intl';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Document } from '@/components/layout/Document';
import { routing } from '@/i18n/routing';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/**
 * The page of the guide's live screens (docs/plans/guide-live-screens.md, 2.3).
 * Its own, beside the app's (app/[locale]/layout.tsx): that one sends the whole
 * app's words with every page, and a topic opens up to five of these at once.
 * Each view brings its own words (components/guide/live/liveScreen.tsx).
 */
export default async function GuideScreenLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return <Document locale={locale}>{children}</Document>;
}
