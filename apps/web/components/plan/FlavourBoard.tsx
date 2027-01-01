'use client';

import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { flavours, tripFlavours, type Flavour } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Sparks } from '@/components/art/Sparks';
import { cx } from '@/lib/cx';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { categoryArt } from './categoryArt';

/**
 * The trip's flavours (docs/plans/playful-planning.md, section 3): what the
 * plan already tastes of, and what it could have. A collection to fill if one
 * likes: a missing flavour opens its steps, and nothing says it must be there.
 */
export function FlavourBoard({
  activities,
  onChoose,
}: {
  activities: TimelineActivity[];
  onChoose: (flavour: Flavour) => void;
}) {
  const t = useTranslations('steps');
  const mix = tripFlavours(activities);
  const found = flavours.filter((f) => mix[f] > 0).length;
  return (
    <section aria-labelledby="flavours" className="flex flex-col gap-2">
      <div>
        <h3 id="flavours" className="flex items-baseline gap-2 text-lg font-extrabold text-text">
          {t('flavours.title')}
          <span className="text-sm font-semibold tabular-nums text-text-muted">
            {t('flavours.found', { found, total: flavours.length })}
          </span>
        </h3>
        <p className="text-sm text-text-muted">
          {found === flavours.length ? t('flavours.all') : t('flavours.hint')}
        </p>
      </div>
      <ul className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 pt-2 [scrollbar-width:none] sm:grid sm:grid-cols-7">
        {flavours.map((f) => {
          const count = mix[f];
          return (
            <li key={f} className="shrink-0">
              <button
                type="button"
                onClick={() => onChoose(f)}
                aria-label={t('flavours.one', { flavour: t(`categories.${f}`), count })}
                className="flex w-[4.75rem] flex-col items-center gap-2 rounded-card px-1 pb-1.5 pt-1 text-center transition-transform hover:scale-105 sm:w-full"
              >
                <span className="relative">
                  <Bubble
                    tone={artTone(categoryArt[f])}
                    muted={!count}
                    className={cx('size-14', !count && 'flavour-missing')}
                  >
                    <ModuleArt kind={categoryArt[f]} live={count > 0} />
                  </Bubble>
                  {count ? (
                    <span
                      aria-hidden
                      className="absolute -end-1 -top-1 grid size-6 place-items-center rounded-pill bg-success text-on-success shadow-card ring-2 ring-surface-raised"
                    >
                      <Check className="size-3.5" strokeWidth={3.5} />
                    </span>
                  ) : null}
                </span>
                <span
                  className={cx(
                    'text-xs font-bold leading-tight',
                    count ? 'text-text' : 'text-text-muted',
                  )}
                >
                  {t(`categories.${f}`)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const SHOWN_MS = 4_500;

/**
 * Says so when a step brings the trip a flavour it did not have: a pill over
 * the plan for a few seconds. Silent when the plan is opened.
 */
export function FlavourNews({ activities }: { activities: TimelineActivity[] }) {
  const t = useTranslations('steps');
  const mix = tripFlavours(activities);
  const found = flavours.filter((f) => mix[f] > 0);
  const [before, setBefore] = useState<readonly Flavour[]>(found);
  const [news, setNews] = useState<Flavour | null>(null);
  if (found.join() !== before.join()) {
    setBefore(found);
    setNews(found.find((f) => !before.includes(f)) ?? null);
  }
  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(() => setNews(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [news]);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-44 z-50 flex justify-center px-4"
    >
      {news ? (
        <div
          key={news}
          className="flavour-news flex max-w-sm items-center gap-3 rounded-card bg-surface-raised py-2.5 pe-5 ps-3 shadow-raised ring-1 ring-inset ring-border/60"
        >
          <Bubble tone={artTone(categoryArt[news])} className="size-14">
            <ModuleArt kind={categoryArt[news]} live />
            <Sparks />
          </Bubble>
          <div className="min-w-0">
            <p className="font-extrabold leading-tight text-text">
              {t('flavours.new', { flavour: t(`categories.${news}`) })}
            </p>
            <p className="text-sm text-text-muted">
              {found.length === flavours.length
                ? t('flavours.newAll')
                : t('flavours.newHint', { found: found.length, total: flavours.length })}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
