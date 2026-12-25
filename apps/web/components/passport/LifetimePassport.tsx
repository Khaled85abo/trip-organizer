'use client';

import { useLocale, useTranslations } from 'next-intl';
import { isStepArt, pickText } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { SectionHeading } from '@/components/ui/PageHero';
import { usePassportStamps } from '@/lib/parse/companions';
import { InkStamp } from './InkStamp';

/**
 * The lifetime passport (docs/plans/day-companions.md, section 8): every
 * country, city and kind of step across the member's trips, from their own
 * stamps. Kept with the archive; nobody else sees it.
 */
export function LifetimePassport() {
  const t = useTranslations('passport');
  const tl = useTranslations('steps.looks');
  const locale = useLocale();
  const { data: stamps } = usePassportStamps();
  if (!stamps?.length) return null;
  const regions = new Intl.DisplayNames([locale], { type: 'region' });
  const countries = [
    ...new Set(stamps.map((s) => s.country).filter((c): c is string => Boolean(c))),
  ];
  const cities = [
    ...new Set(stamps.map((s) => s.destination).filter((c): c is string => Boolean(c))),
  ];
  const trips = new Set(stamps.map((s) => s.tripId)).size;
  const kinds = new Map<string, number>();
  for (const s of stamps) if (isStepArt(s.art)) kinds.set(s.art, (kinds.get(s.art) ?? 0) + 1);
  const top = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const rare = stamps.filter((s) => s.rare).slice(0, 6);

  return (
    <section aria-labelledby="lifetime-passport" className="flex flex-col gap-3">
      <SectionHeading id="lifetime-passport" title={t('lifetime')} hint={t('lifetimeHint')} />
      <div className="card flex flex-col gap-4 p-4 sm:p-5">
        <p className="text-text">
          {t('lifetimeCounts', { stamps: stamps.length, trips, countries: countries.length })}
        </p>
        {countries.length ? (
          <p className="text-sm text-text-muted">
            {countries.map((c) => regions.of(c) ?? c).join(' · ')}
          </p>
        ) : null}
        {cities.length ? (
          <p dir="auto" className="text-sm text-text-muted">
            {cities.join(' · ')}
          </p>
        ) : null}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {top.map(([art, n]) => (
            <li
              key={art}
              className="flex items-center gap-2 rounded-control bg-surface-sunken px-3 py-2"
            >
              {isStepArt(art) ? <ModuleArt kind={art} className="size-8" /> : null}
              <span className="text-sm font-semibold text-text">
                {isStepArt(art) ? tl(art) : art}: {n}
              </span>
            </li>
          ))}
        </ul>
        {rare.length ? (
          <ul className="flex flex-wrap gap-3">
            {rare.map((s) => (
              <li key={s.id} className="flex w-24 flex-col items-center gap-1 text-center">
                <InkStamp
                  id={s.id}
                  art={isStepArt(s.art) ? s.art : 'sparkles'}
                  date={t(`rare.${s.rare!}`)}
                  place={null}
                  rare
                  className="w-20"
                />
                <span className="line-clamp-2 text-xs text-text-muted">
                  {pickText(s.tripTitle, locale)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
