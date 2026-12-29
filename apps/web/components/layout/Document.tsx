import type { ReactNode } from 'react';
import { localeDirection, type Locale } from '@trip-organizer/shared';
import { readAppearance } from '@/lib/appearance/server';
import { fontVariables } from '@/lib/theme/fonts';
import '@/styles/globals.css';

/** The page around everything: its language, writing direction, colours and fonts. */
export async function Document({ locale, children }: { locale: Locale; children: ReactNode }) {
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
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
