import { Languages } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { languages, productionLocales } from '@trip-organizer/shared';
import { ScreenCode } from '@/components/bigScreen/ScreenCode';
import { Link } from '@/i18n/navigation';
import { readAppearance } from '@/lib/appearance/server';
import { ThemeScope } from '@/lib/theme/ThemeScope';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** What someone opens on a TV: a number from an organizer's phone, and nothing to sign in to. */
export default async function ScreenCodePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('partnerView');
  const { mode } = await readAppearance();
  return (
    <ThemeScope themeId="home" mode={mode} ambient={false} className="min-h-dvh">
      <main
        id="main"
        className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-8"
      >
        <ScreenCode />
        <nav aria-label={t('language')} className="flex flex-wrap justify-center gap-1 text-sm">
          <Languages aria-hidden className="size-4 self-center text-text-muted" />
          {productionLocales.map((l) => (
            <Link
              key={l}
              href="/screen"
              locale={l}
              lang={l}
              aria-current={l === locale ? 'true' : undefined}
              className="inline-flex min-h-11 items-center rounded-pill px-3 aria-[current=true]:bg-primary-soft aria-[current=true]:font-semibold"
            >
              {languages[l].name}
            </Link>
          ))}
        </nav>
      </main>
    </ThemeScope>
  );
}
