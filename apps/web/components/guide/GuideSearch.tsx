'use client';

import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import { searchGuide, type GuideEntry } from '@/lib/guide/search';

/** At most this many results: past them, another word helps more than a longer list. */
const MOST = 12;

/** Finds a topic by any of its words, as they are typed. Works offline: the words come with the page. */
export function GuideSearch({ entries }: { entries: GuideEntry[] }) {
  const t = useTranslations('guide');
  const tSearch = useTranslations('trips.search');
  const [query, setQuery] = useState('');
  const asked = useDeferredValue(query.trim());
  const hits = useMemo(() => searchGuide(entries, asked), [entries, asked]);
  const input = useRef<HTMLInputElement>(null);
  const status = useId();

  return (
    <search className="mt-5 block">
      <div className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
        />
        <input
          ref={input}
          id="guide-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('search')}
          aria-describedby={status}
          placeholder={t('search')}
          autoComplete="off"
          className="h-14 w-full rounded-pill bg-surface-raised ps-12 pe-14 text-base text-text shadow-card ring-1 ring-inset ring-border/70 placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            aria-label={tSearch('clear')}
            onClick={() => {
              setQuery('');
              input.current?.focus();
            }}
            className="absolute end-2.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-text-muted hover:bg-surface-sunken"
          >
            <X aria-hidden className="size-5" />
          </button>
        ) : null}
      </div>
      <p id={status} role="status" className="px-4 pt-2 text-sm text-text-muted empty:hidden">
        {asked ? (hits.length ? t('searchResults', { count: hits.length }) : t('searchEmpty')) : ''}
      </p>
      {asked && hits.length ? (
        <ul className="card mt-2 divide-y divide-border/70 overflow-hidden p-0">
          {hits.slice(0, MOST).map(({ entry, heading }) => (
            <li key={entry.href}>
              <Link
                href={heading ? `${entry.href}#${heading.id}` : entry.href}
                className="flex flex-col gap-0.5 px-4 py-3 hover:bg-primary/8"
              >
                <span className="font-extrabold leading-snug text-text">
                  {entry.title}
                  {heading ? (
                    <span className="font-semibold text-text-muted"> · {heading.text}</span>
                  ) : null}
                </span>
                <span className="text-sm leading-snug text-text-muted">{entry.summary}</span>
                <span className="text-xs font-bold text-primary">{entry.role}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </search>
  );
}
