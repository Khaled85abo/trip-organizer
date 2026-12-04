import type { Metadata, Viewport } from 'next';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { localeDirection } from '@trip-organizer/shared';
import { routing } from '@/i18n/routing';
import { AppearanceProvider } from '@/lib/appearance/AppearanceProvider';
import { readAppearance } from '@/lib/appearance/server';
import { MotionProvider } from '@/lib/motion/MotionProvider';
import { fontVariables } from '@/lib/theme/fonts';
import { ThemeProvider } from '@/lib/theme/ThemeContext';
import '@/styles/globals.css';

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
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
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
    <html
      lang={locale}
      dir={localeDirection(locale)}
      data-theme="home"
      data-mode={mode}
      data-motion={motion}
      className={fontVariables}
    >
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>
          <AppearanceProvider initialMode={mode} initialMotion={motion}>
            <ThemeProvider themeId="home">
              <MotionProvider>{children}</MotionProvider>
            </ThemeProvider>
          </AppearanceProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
