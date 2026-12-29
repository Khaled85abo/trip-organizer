import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { routing } from '@/i18n/routing';
import { AppearanceProvider } from '@/lib/appearance/AppearanceProvider';
import { readAppearance } from '@/lib/appearance/server';
import { Document } from '@/components/layout/Document';
import { PwaSetup } from '@/components/pwa/PwaSetup';
import { MotionProvider } from '@/lib/motion/MotionProvider';
import { ThemeProvider } from '@/lib/theme/ThemeContext';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'app' });
  return {
    title: { default: t('name'), template: `%s · ${t('name')}` },
    description: t('tagline'),
    // Installable from the home screen (app/manifest.ts; iOS reads the Apple tags).
    icons: {
      icon: [
        { url: '/icons/icon-32.png', sizes: '32x32', type: 'image/png' },
        { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      apple: '/icons/apple-touch-icon.png',
    },
    appleWebApp: { title: t('name'), statusBarStyle: 'default' },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#D7E0FA' },
    { media: '(prefers-color-scheme: dark)', color: '#0B112C' },
  ],
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { mode, motion } = await readAppearance();

  return (
    <Document locale={locale}>
      <NextIntlClientProvider>
        <AppearanceProvider initialMode={mode} initialMotion={motion}>
          <ThemeProvider themeId="home">
            <MotionProvider>{children}</MotionProvider>
            <PwaSetup />
          </ThemeProvider>
        </AppearanceProvider>
      </NextIntlClientProvider>
    </Document>
  );
}
