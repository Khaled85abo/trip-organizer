'use client';

import { useLocale, useTranslations } from 'next-intl';
import { AppMark } from '@/components/art/AppMark';
import { Link, usePathname } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/**
 * The guide's top bar: the app mark back to the guide's start, the guide's
 * languages, and the way into the app. The guide is public: no trip data.
 */
const languages = [
  { locale: 'en', label: 'English' },
  { locale: 'sv', label: 'Svenska' },
] as const;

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
        <nav aria-label={t('language')} className="flex items-center gap-1">
          {languages.map((l) => (
            <Link
              key={l.locale}
              href={pathname}
              locale={l.locale}
              lang={l.locale}
              aria-current={l.locale === locale ? 'true' : undefined}
              className={cx(
                'rounded-pill px-3 py-1.5 text-sm font-bold',
                l.locale === locale ? 'glass text-text' : 'text-text-muted hover:text-text',
              )}
            >
              {l.label}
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
