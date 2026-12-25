'use client';

import { Compass, Search, SearchX, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import type { TripSummary } from '@/lib/parse/trips';
import {
  FIND_FROM,
  filterTrips,
  hasFilters,
  noFilters,
  roleOptions,
  splitTrips,
  yearOptions,
  type RoleFilter,
  type TripFilters,
  type TripView,
} from '@/lib/trip/findTrips';
import { TripCard } from './TripCard';

/** Where each list lives: Home for upcoming and current trips, the Old trips tab for the rest. */
export const tripListPaths: Record<TripView, string> = {
  upcoming: '/trips',
  ended: '/trips/past',
};

/**
 * One of the two trip lists: Home (upcoming and current trips, soonest
 * first) or Old trips (newest first, with their keepsake look). From four
 * trips on, a search over names and places and filters for the member's role
 * and, among old trips, the year. A search with nothing here but matches in
 * the other list offers them, taking the search along (`?q=`).
 */
export function TripFinder({
  trips,
  view,
  initialQuery = '',
  now,
}: {
  /** All the member's trips: the list shows its own, and counts the other's matches. */
  trips: TripSummary[];
  view: TripView;
  initialQuery?: string;
  now?: Date;
}) {
  const t = useTranslations('trips');
  const split = useMemo(() => splitTrips(trips, now), [trips, now]);
  const mine = split[view];
  const other: TripView = view === 'upcoming' ? 'ended' : 'upcoming';
  const [filters, setFilters] = useState<TripFilters>({ ...noFilters, query: initialQuery });
  // A search brought from the other list keeps its box, however few trips are here.
  const [broughtQuery] = useState(Boolean(initialQuery));

  const canFind = mine.length >= FIND_FROM || broughtQuery;
  const roles = roleOptions(mine);
  const years = view === 'ended' ? yearOptions(mine) : [];
  const showYears = canFind && years.length > 1;
  const year = filters.year && years.includes(filters.year) ? filters.year : null;
  const applied: TripFilters = canFind ? { ...filters, year } : noFilters;
  const shown = filterTrips(mine, applied);
  const filtering = hasFilters(applied);
  // Elsewhere, only the words count: roles and years are this list's own.
  const elsewhere = filters.query.trim()
    ? filterTrips(split[other], { ...noFilters, query: filters.query })
    : [];

  const toggle = <K extends 'role' | 'year'>(key: K, value: TripFilters[K]) =>
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));

  return (
    <div className="flex flex-col gap-4">
      <p className="sr-only" aria-live="polite">
        {filtering ? t('matches', { count: shown.length }) : t('count', { count: mine.length })}
      </p>

      {canFind ? (
        <div className="flex flex-col gap-3">
          <div role="search">
            <label className="relative block">
              <span className="sr-only">{t('search.label')}</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
              />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                placeholder={t('search.placeholder')}
                enterKeyHint="search"
                className="h-12 w-full rounded-pill bg-surface ps-12 pe-12 text-base text-text shadow-card ring-1 ring-inset ring-border/70 placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-search-cancel-button]:hidden"
              />
              {filters.query ? (
                <button
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, query: '' }))}
                  aria-label={t('search.clear')}
                  className="absolute end-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-pill text-text-muted hover:bg-surface-sunken"
                >
                  <X aria-hidden className="size-4" />
                </button>
              ) : null}
            </label>
          </div>

          {roles.length > 1 || showYears ? (
            <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              <Chip
                pressed={!filters.role && !year}
                onClick={() => setFilters((f) => ({ ...f, role: null, year: null }))}
              >
                {t('filters.all')}
              </Chip>
              {roles.length > 1 ? (
                <div role="group" aria-label={t('filters.role')} className="flex shrink-0 gap-2">
                  {roles.map((r: RoleFilter) => (
                    <Chip key={r} pressed={filters.role === r} onClick={() => toggle('role', r)}>
                      {t(`filters.roles.${r}`)}
                    </Chip>
                  ))}
                </div>
              ) : null}
              {showYears ? (
                <>
                  {roles.length > 1 ? (
                    <span aria-hidden className="h-6 w-px shrink-0 bg-border-strong/40" />
                  ) : null}
                  <div role="group" aria-label={t('filters.year')} className="flex shrink-0 gap-2">
                    {years.map((y) => (
                      <Chip key={y} pressed={year === y} onClick={() => toggle('year', y)}>
                        {y}
                      </Chip>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {shown.length ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {shown.map((trip) => (
            <TripCard key={trip.id} trip={trip} memory={view === 'ended'} />
          ))}
        </ul>
      ) : filtering ? (
        <EmptyState
          illustration={<SearchX className="size-10" strokeWidth={1.5} />}
          title={t('noMatch.title')}
          body={t('noMatch.body')}
        >
          <div className="flex flex-wrap justify-center gap-2">
            {elsewhere.length ? (
              <Button asChild>
                <Link
                  href={{
                    pathname: tripListPaths[other],
                    query: { q: filters.query.trim() },
                  }}
                >
                  {t(other === 'ended' ? 'noMatch.inOld' : 'noMatch.inUpcoming', {
                    count: elsewhere.length,
                  })}
                </Link>
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setFilters(noFilters)}>
              {t('noMatch.clear')}
            </Button>
          </div>
        </EmptyState>
      ) : view === 'upcoming' ? (
        <EmptyState
          illustration={<Compass className="floaty size-11" strokeWidth={1.5} />}
          title={t('noUpcoming.title')}
          body={t('noUpcoming.body')}
        >
          {split.ended.length ? (
            <Button variant="secondary" asChild>
              <Link href={tripListPaths.ended}>
                {t('noUpcoming.seeOld', { count: split.ended.length })}
              </Link>
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <EmptyState
          illustration={<AppIcon name="old-trips" size="lg" />}
          title={t('noOld.title')}
          body={t('noOld.body')}
        />
      )}
    </div>
  );
}

/** A filter chip: on or off, like the step gallery's categories. */
function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        'min-h-10 shrink-0 rounded-pill px-4 text-sm font-bold transition-colors',
        pressed
          ? 'bg-primary text-on-primary shadow-card'
          : 'bg-surface text-text ring-1 ring-inset ring-border/70 hover:ring-primary/50',
      )}
    >
      {children}
    </button>
  );
}
