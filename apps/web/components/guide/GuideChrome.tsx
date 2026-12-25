'use client';

import { useLocale, useTranslations } from 'next-intl';
import { languages, productionLocales } from '@trip-organizer/shared';
import { AppMark } from '@/components/art/AppMark';
import { Link, usePathname } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/**
 * The guide's top bar: the app mark back to the guide's start, the guide's
 * languages, and the way into the app. The guide is public: no trip data.
 */
export function GuideChrome() {
  const t = useTranslations('guide');
  const locale = useLocale();
  const pathname = usePathname();
  return (
    <header className="guide-no-print mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
      <Link href="/guide" className="flex items-center gap-2.5 text-lg font-extrabold text-text">
        <AppMark className="size-10" />
        {t('title')}
      </Link>
      <div className="flex items-center gap-1">
        <nav aria-label={t('language')} className="flex flex-wrap items-center gap-1">
          {productionLocales.map((l) => (
            <Link
              key={l}
              href={pathname}
              locale={l}
              lang={l}
              aria-current={l === locale ? 'true' : undefined}
              className={cx(
                'rounded-pill px-3 py-1.5 text-sm font-bold',
                l === locale ? 'glass text-text' : 'text-text-muted hover:text-text',
              )}
            >
              {languages[l].name}
            </Link>
          ))}
        </nav>
        <Link
          href="/trips"
          className="ms-1 rounded-pill px-3 py-1.5 text-sm font-bold text-primary hover:underline"
        >
          {t('toApp')}
        </Link>
      </div>
    </header>
  );
}
