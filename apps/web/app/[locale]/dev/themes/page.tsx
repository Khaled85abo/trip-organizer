import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { tripThemeIds } from '@trip-organizer/shared';
import { ThemeShowcase } from '@/components/theme/ThemeShowcase';
import { isDev } from '@/lib/env';
import { AmbientLayer } from '@/lib/theme/ambient/AmbientLayer';
import { ThemeProvider } from '@/lib/theme/ThemeContext';

/** Development only: every trip theme in light and dark, side by side. */
export default async function ThemeGalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  if (!isDev) notFound();
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  return (
    <main id="main" className="mx-auto flex max-w-7xl flex-col gap-8 p-6">
      <header>
        <h1 className="font-display text-4xl">{t('devThemes.title')}</h1>
        <p className="text-text-muted">{t('devThemes.body')}</p>
      </header>
      {tripThemeIds.map((id) => (
        <section key={id} aria-labelledby={`theme-${id}`} className="flex flex-col gap-3">
          <h2 id={`theme-${id}`} className="font-display text-2xl">
            {t(`themes.${id}`)}
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {(['light', 'dark'] as const).map((mode) => (
              <div
                key={mode}
                data-theme={id}
                data-mode={mode}
                className="relative isolate overflow-hidden rounded-card border border-border p-5"
              >
                <ThemeProvider themeId={id}>
                  <AmbientLayer position="absolute" />
                  <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-text-muted">
                    {t(`appearance.mode.${mode}`)}
                  </p>
                  <ThemeShowcase />
                </ThemeProvider>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
