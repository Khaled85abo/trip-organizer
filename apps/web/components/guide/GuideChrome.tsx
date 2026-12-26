'use client';

import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { languages, productionLocales } from '@trip-organizer/shared';
import { AppMark } from '@/components/art/AppMark';
import { Link, usePathname } from '@/i18n/navigation';
import { cx } from '@/lib/cx';

/**
 * The guide's top bar: the app mark back to the guide's start, the search, the
 * guide's languages, and the way into the app. The guide is public: no trip data.
 */
export function GuideChrome() {
  const t = useTranslations('guide');
  return (
    <header className="guide-no-print mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 pt-4 sm:px-6">
      <Link
        href="/guide"
        className="flex min-w-0 items-center gap-2.5 text-lg font-extrabold leading-tight text-text"
      >
        <AppMark className="size-10 shrink-0" />
        <span className="max-sm:sr-only">{t('title')}</span>
      </Link>
      <div className="flex shrink-0 items-center gap-1">
        <Link
          href="/guide#guide-search"
          aria-label={t('search')}
          title={t('search')}
          className="grid size-10 place-items-center rounded-full text-text-muted hover:bg-primary/10 hover:text-primary"
        >
          <Search aria-hidden className="size-5" />
        </Link>
        <LanguageMenu />
        <Link
          href="/trips"
          className="inline-flex min-h-10 items-center rounded-pill px-3 text-sm font-bold text-primary hover:bg-primary/10"
        >
          {t('toApp')}
        </Link>
      </div>
    </header>
  );
}

/** Ten languages behind one button: the same page in another language. */
function LanguageMenu() {
  const t = useTranslations('guide');
  const locale = useLocale();
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const current = productionLocales.find((l) => l === locale);

  // A <details> stays open by itself: closed by Escape, a tap beside it, and a choice.
  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    const onPointer = (e: PointerEvent) => {
      if (!el.contains(e.target as Node)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !el.open) return;
      el.open = false;
      el.querySelector('summary')?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <details ref={menu} className="relative">
      <summary
        aria-label={`${t('language')}: ${current ? languages[current].name : locale}`}
        className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded-pill px-2.5 text-sm font-bold text-text-muted hover:bg-primary/10 hover:text-text [&::-webkit-details-marker]:hidden"
      >
        <Globe aria-hidden className="size-5" />
        <span aria-hidden className="hidden sm:inline">
          {current ? languages[current].name : locale}
        </span>
        <ChevronDown aria-hidden className="size-4" />
      </summary>
      <nav
        aria-label={t('language')}
        className="card absolute end-0 z-30 mt-2 w-52 p-2 shadow-raised"
      >
        <ul>
          {productionLocales.map((l) => (
            <li key={l}>
              <Link
                href={pathname}
                locale={l}
                lang={l}
                aria-current={l === locale ? 'true' : undefined}
                onClick={() => {
                  if (menu.current) menu.current.open = false;
                }}
                className={cx(
                  'flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 text-sm font-bold hover:bg-primary/10',
                  l === locale ? 'text-primary' : 'text-text',
                )}
              >
                {languages[l].name}
                {l === locale ? <Check aria-hidden className="size-4" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
