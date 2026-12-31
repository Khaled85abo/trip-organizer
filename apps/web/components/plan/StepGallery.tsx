'use client';

import { Heart, Search, Sparkles, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  pickText,
  stepCategories,
  stepKinds,
  topWishes,
  utcToZonedDate,
  type StepCategory,
  type StepKind,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/lib/cx';
import { useTripWishes } from '@/lib/parse/playful';
import type { TimelineActivity, TripInfo } from '@/lib/parse/timeline';
import { fold } from '@/lib/text/fold';
import { categoryArt } from './categoryArt';
import { FlavourBoard } from './FlavourBoard';
import { IdeaTable } from './IdeaTable';

/**
 * The step gallery (docs/03-activity-modules.md#step-gallery): every kind of
 * step the organizer can add, grouped and searchable, each with its live
 * illustration. Browsing it is half the planning: the zoo, the sauna and the
 * boat are right there. First comes the game (docs/plans/playful-planning.md):
 * dice that deal ideas for the day, the flavours the trip has so far, and what
 * the members put hearts on. Then the trip's own steps, to use again.
 */
export function StepGallery({
  open,
  onOpenChange,
  trip,
  day,
  dayLabel,
  activities,
  onPick,
  onReuse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trip: Pick<TripInfo, 'id' | 'timeZone' | 'startDate' | 'destinationGeo'>;
  /** The day the new step goes to, `YYYY-MM-DD`; the trip's first when unknown. */
  day: string | null;
  /** "Day 2 · Tuesday 8 December", where the new step goes. */
  dayLabel: string | null;
  /** The trip's steps so far, to use again. */
  activities: TimelineActivity[];
  onPick: (kind: StepKind) => void;
  onReuse: (activity: TimelineActivity) => void;
}) {
  const t = useTranslations('steps');
  const tc = useTranslations('common');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const format = useFormatter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<StepCategory | 'all'>('all');
  const { timeZone } = trip;
  const { data: wishes } = useTripWishes(trip.id, open);
  const hearts = wishes?.hearts ?? {};
  const wished = topWishes(hearts);

  const name = (kind: StepKind) => t(`kinds.${kind.id as 'zoo'}.name`);
  const description = (kind: StepKind) => t(`kinds.${kind.id as 'zoo'}.description`);
  /** Other words people use for it ("tube", "subway" for the metro), searched but not shown. */
  const keywords = (kind: StepKind) => t(`kinds.${kind.id as 'zoo'}.keywords`);

  const used = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of activities) {
      const art = activityArt(a);
      counts.set(art, (counts.get(art) ?? 0) + 1);
    }
    return counts;
  }, [activities]);

  // Every word must be found, in any order: "night train", "boat island".
  const needle = fold(query.trim());
  const words = needle.split(/\s+/).filter(Boolean);
  const found = (stepKinds as readonly StepKind[]).filter((kind) => {
    if (!words.length) return true;
    const haystack = fold(
      [
        name(kind),
        description(kind),
        keywords(kind),
        t(`categories.${kind.category}`),
        tm(`${kind.type}.name`),
      ].join(' '),
    );
    return words.every((word) => haystack.includes(word));
  });
  const matches = found.filter((kind) => category === 'all' || kind.category === category);
  /** While searching, each group's chip says how many of its steps match. */
  const foundIn = (c: StepCategory | 'all') =>
    c === 'all' ? found.length : found.filter((kind) => kind.category === c).length;

  // The trip's own steps, once each look, newest last: a quick way to repeat a lunch or a ferry.
  const reusable = useMemo(() => {
    const seen = new Set<string>();
    return [...activities]
      .filter((a) => a.status !== 'cancelled')
      .filter((a) => {
        const key = `${activityArt(a)}:${pickText(a.title, locale)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 12);
  }, [activities, locale]);

  // What the dice go by: the day's month, and what it ends with so far.
  const date = day || utcToZonedDate(new Date(trip.startDate), timeZone);
  const last =
    activities
      .filter(
        (a) => a.status !== 'cancelled' && utcToZonedDate(new Date(a.startAt), timeZone) === date,
      )
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .at(-1) ?? null;

  const sections = (category === 'all' ? stepCategories : [category])
    .map((c) => ({ category: c, kinds: matches.filter((k) => k.category === c) }))
    .filter((s) => s.kinds.length);

  const close = (next: boolean) => {
    if (!next) {
      setQuery('');
      setCategory('all');
    }
    onOpenChange(next);
  };

  let index = 0;

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="xl"
      closeLabel={tc('close')}
      title={t('title')}
      description={dayLabel ? t('subtitle', { day: dayLabel }) : t('subtitleNoDay')}
    >
      <div className="flex flex-col gap-5">
        <div className="sticky -top-4 z-10 -mx-5 -mt-4 flex flex-col gap-3 bg-surface-raised px-5 pb-3 pt-4 shadow-[0_10px_16px_-14px_rgb(26_35_80/0.35)]">
          <label className="relative block">
            <span className="sr-only">{t('searchLabel')}</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="h-12 w-full rounded-pill bg-surface ps-12 pe-12 text-base text-text shadow-card ring-1 ring-inset ring-border/70 placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t('clearSearch')}
                className="absolute end-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-pill text-text-muted hover:bg-surface-sunken"
              >
                <X aria-hidden className="size-4" />
              </button>
            ) : null}
          </label>
          <div
            role="group"
            aria-label={t('categoriesLabel')}
            className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
          >
            {(['all', ...stepCategories] as const).map((c) => {
              const selected = category === c;
              const count = needle ? foundIn(c) : null;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(c)}
                  className={cx(
                    'flex shrink-0 items-center gap-2 rounded-pill py-1.5 ps-1.5 pe-4 text-sm font-bold transition-[color,background-color,opacity]',
                    selected
                      ? 'bg-primary text-on-primary shadow-card'
                      : 'bg-surface text-text ring-1 ring-inset ring-border/70 hover:ring-primary/50',
                    count === 0 && !selected && 'opacity-55',
                  )}
                >
                  {c === 'all' ? (
                    <span className="grid size-7 place-items-center">
                      <Sparkles aria-hidden className="size-4" />
                    </span>
                  ) : (
                    <Bubble tone={artTone(categoryArt[c])} className="size-7">
                      <ModuleArt kind={categoryArt[c]} />
                    </Bubble>
                  )}
                  {c === 'all' ? t('all') : t(`categories.${c}`)}
                  {count !== null ? (
                    <span
                      className={cx(
                        'min-w-5 rounded-pill px-1.5 text-center text-xs tabular-nums',
                        selected ? 'bg-on-primary/20' : 'bg-surface-sunken text-text-muted',
                      )}
                    >
                      <span className="sr-only">{t('matchCount', { count })}</span>
                      <span aria-hidden>{count}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {!needle && category === 'all' ? (
          <>
            <IdeaTable
              key={date}
              activities={activities}
              last={last}
              month={Number(date.slice(5, 7))}
              latitude={trip.destinationGeo?.lat ?? null}
              hearts={hearts}
              onPick={onPick}
            />
            <FlavourBoard activities={activities} onChoose={setCategory} />
            {wished.length ? (
              <section aria-labelledby="steps-wished" className="flex flex-col gap-2">
                <div>
                  <h3 id="steps-wished" className="text-lg font-extrabold text-text">
                    {t('wished')}
                  </h3>
                  <p className="text-sm text-text-muted">{t('wishedHint')}</p>
                </div>
                <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none]">
                  {wished.map(({ kind, hearts: count }) => (
                    <li key={kind.id} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => onPick(kind)}
                        data-tone={artTone(kind.art)}
                        className="step-tile relative flex h-full w-36 flex-col items-center gap-2 rounded-card px-3 pb-3 pt-4 text-center"
                      >
                        <HeartCount count={count} label={t('hearts', { count })} />
                        <Bubble tone={artTone(kind.art)} className="size-16">
                          <ModuleArt kind={kind.art} live />
                        </Bubble>
                        <span className="line-clamp-2 text-sm font-bold leading-tight text-text">
                          {name(kind)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : wishes && new Date(trip.startDate) > new Date() ? (
              <p className="flex items-center gap-2 text-sm text-text-muted">
                <Heart aria-hidden className="size-4 shrink-0 text-[#e11d48]" />
                {t('wishAsk')}
              </p>
            ) : null}
          </>
        ) : null}

        {reusable.length && !needle && category === 'all' ? (
          <section aria-labelledby="steps-in-trip" className="flex flex-col gap-2">
            <div>
              <h3 id="steps-in-trip" className="text-lg font-extrabold text-text">
                {t('inTrip')}
              </h3>
              <p className="text-sm text-text-muted">{t('inTripHint')}</p>
            </div>
            <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 pt-1 [scrollbar-width:none]">
              {reusable.map((activity) => (
                <li key={activity.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onReuse(activity)}
                    className="step-tile flex w-36 flex-col items-center gap-2 rounded-card px-3 pb-3 pt-4 text-center"
                    data-tone={activityTone(activity)}
                    aria-label={t('reuse', { title: pickText(activity.title, locale) })}
                  >
                    <Bubble tone={activityTone(activity)} className="size-14">
                      <ModuleArt kind={activityArt(activity)} live />
                    </Bubble>
                    <span className="line-clamp-2 text-sm font-bold leading-tight text-text">
                      {pickText(activity.title, locale)}
                    </span>
                    <span className="text-xs tabular-nums text-text-muted">
                      {format.dateTime(new Date(activity.startAt), {
                        weekday: 'short',
                        hour: activity.allDay ? undefined : 'numeric',
                        minute: activity.allDay ? undefined : '2-digit',
                        timeZone,
                      })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {sections.length ? (
          sections.map((section) => (
            <section
              key={section.category}
              aria-labelledby={`steps-${section.category}`}
              className="flex flex-col gap-3"
            >
              <h3
                id={`steps-${section.category}`}
                className="flex items-baseline gap-2 text-lg font-extrabold text-text"
              >
                {t(`categories.${section.category}`)}
                <span className="text-sm font-semibold text-text-muted">
                  {section.kinds.length}
                </span>
              </h3>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {section.kinds.map((kind) => {
                  const count = used.get(kind.art) ?? 0;
                  const loved = hearts[kind.id] ?? 0;
                  const i = index++;
                  return (
                    <li
                      key={kind.id}
                      className="step-tile-in"
                      style={{ '--i': i } as React.CSSProperties}
                    >
                      <button
                        type="button"
                        onClick={() => onPick(kind)}
                        data-tone={artTone(kind.art)}
                        className="step-tile relative flex h-full w-full flex-col items-center gap-2 rounded-card px-3 pb-4 pt-5 text-center"
                      >
                        {loved ? (
                          <HeartCount count={loved} label={t('hearts', { count: loved })} />
                        ) : null}
                        {count ? (
                          <span className="absolute end-2 top-2 rounded-pill bg-surface-raised/90 px-2 py-0.5 text-[0.6875rem] font-bold text-text-muted shadow-card">
                            {t('usedCount', { count })}
                          </span>
                        ) : null}
                        <Bubble tone={artTone(kind.art)} className="size-24 sm:size-28">
                          <ModuleArt kind={kind.art} live />
                        </Bubble>
                        <span className="mt-1 font-extrabold leading-tight text-text">
                          {name(kind)}
                        </span>
                        <span className="line-clamp-2 text-xs leading-snug text-text-muted">
                          {description(kind)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <Bubble tone="sand" className="size-24">
              <ModuleArt kind="sparkles" live />
            </Bubble>
            <p className="font-bold text-text">{t('noMatch', { query: query.trim() })}</p>
            <p className="max-w-sm text-sm text-text-muted">{t('noMatchHint')}</p>
            <button
              type="button"
              onClick={() => onPick(stepKinds.find((k) => k.id === 'custom')!)}
              className="rounded-pill bg-cta px-5 py-2.5 font-bold text-on-cta"
            >
              {t('customStep')}
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** How many members put a heart on it, in the tile's corner. */
function HeartCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="absolute start-2 top-2 z-10 inline-flex items-center gap-1 rounded-pill bg-surface-raised/90 px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums text-text shadow-card">
      <Heart aria-hidden className="size-3 fill-[#e11d48] text-[#e11d48]" />
      <span aria-hidden>{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
