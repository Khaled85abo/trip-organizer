'use client';

import { Compass, Search, SearchX, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useViewTabs, ViewTabs } from '@/components/ui/ViewTabs';
import { cx } from '@/lib/cx';
import type { TripSummary } from '@/lib/parse/trips';
import {
  FIND_FROM,
  filterTrips,
  hasFilters,
  initialView,
  noFilters,
  roleOptions,
  splitTrips,
  tripViews,
  yearOptions,
  type RoleFilter,
  type TripFilters,
  type TripView,
} from '@/lib/trip/findTrips';
import { TripCard } from './TripCard';

/**
 * The trip list with ways to find a trip: Upcoming and Ended as tabs once a
 * trip has ended (ended trips keep their photos and their keepsake look), and
 * from four trips on a search over names and places with filters for the
 * member's role and, among ended trips, the year. The tabs count what matches.
 */
export function TripFinder({
  trips,
  requested,
  now,
}: {
  trips: TripSummary[];
  requested?: TripView;
  now?: Date;
}) {
  const t = useTranslations('trips');
  const tabs = useViewTabs();
  const split = useMemo(() => splitTrips(trips, now), [trips, now]);
  const showTabs = split.ended.length > 0;
  const [chosen, setChosen] = useState<TripView>(() => initialView(split, requested));
  const view: TripView = showTabs ? chosen : 'upcoming';
  const [filters, setFilters] = useState<TripFilters>(noFilters);

  const canFind = trips.length >= FIND_FROM;
  const roles = roleOptions(trips);
  const years = yearOptions(split.ended);
  const showYears = canFind && view === 'ended' && years.length > 1;
  // The year narrows ended trips only, and only to a year they have.
  const year = filters.year && years.includes(filters.year) ? filters.year : null;
  const applied = (v: TripView): TripFilters =>
    canFind ? { ...filters, year: v === 'ended' ? year : null } : noFilters;
  const matches: Record<TripView, TripSummary[]> = {
    upcoming: filterTrips(split.upcoming, applied('upcoming')),
    ended: filterTrips(split.ended, applied('ended')),
  };
  const filtering = hasFilters(applied(view));
  const shown = matches[view];
  const other: TripView = view === 'upcoming' ? 'ended' : 'upcoming';

  /** Keeps the view in the address, so coming Back from a trip returns to it. */
  const pick = (next: TripView) => {
    setChosen(next);
    const url = new URL(window.location.href);
    if (next === 'ended') url.searchParams.set('view', 'ended');
    else url.searchParams.delete('view');
    window.history.replaceState(null, '', url);
  };
  const toggle = <K extends 'role' | 'year'>(key: K, value: TripFilters[K]) =>
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));

  return (
    <div className="flex flex-col gap-4">
      <p className="sr-only" aria-live="polite">
        {filtering ? t('matches', { count: shown.length }) : t('count', { count: trips.length })}
      </p>

      {showTabs ? (
        <ViewTabs
          id={tabs.id}
          label={t('views.label')}
          value={view}
          onChange={pick}
          tabs={tripViews.map((v) => ({
            value: v,
            label: t(`views.${v}`),
            count: matches[v].length,
          }))}
          className="sm:max-w-sm"
        />
      ) : null}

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
                pressed={!filters.role && !(showYears && year)}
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

      <div {...(showTabs ? tabs.panelProps(view) : {})} className="flex flex-col gap-4">
        {view === 'ended' ? (
          <p className="px-1 text-sm text-text-muted">{t('memoriesHint')}</p>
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
              {showTabs && matches[other].length ? (
                <Button onClick={() => pick(other)}>
                  {t(other === 'ended' ? 'noMatch.inEnded' : 'noMatch.inUpcoming', {
                    count: matches[other].length,
                  })}
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setFilters(noFilters)}>
                {t('noMatch.clear')}
              </Button>
            </div>
          </EmptyState>
        ) : (
          <EmptyState
            illustration={<Compass className="floaty size-11" strokeWidth={1.5} />}
            title={t('noUpcoming.title')}
            body={t('noUpcoming.body')}
          />
        )}
      </div>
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
