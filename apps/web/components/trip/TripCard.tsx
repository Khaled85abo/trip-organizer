'use client';

import { CalendarDays, ChevronRight, Images } from 'lucide-react';
import { motion } from 'motion/react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { isThemeId, pickText } from '@trip-organizer/shared';
import { Scenery } from '@/components/art/Scenery';
import { Link } from '@/i18n/navigation';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';
import type { TripSummary } from '@/lib/parse/trips';

/**
 * A trip in the list. Its top shows the trip theme's own scenery in the
 * theme's own colours, so every trip is recognisable before you open it.
 */
/** `memory`: a trip that is over, shown in Memories with its keepsake look. */
export function TripCard({ trip, memory }: { trip: TripSummary; memory?: boolean }) {
  const t = useTranslations('trips');
  const format = useFormatter();
  const locale = useLocale();
  const { mode } = useOptionalAppearance();
  const title = pickText(trip.title, locale);
  const dates = format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
    dateStyle: 'medium',
    timeZone: trip.timeZone,
  });

  return (
    <motion.li layout layoutId={`trip-card-${trip.id}`} className="min-w-0 list-none">
      <Link
        href={`/trips/${trip.id}`}
        aria-label={t('open', { title })}
        className="card group block overflow-hidden p-0 transition-transform duration-200 hover:-translate-y-0.5"
      >
        <div
          data-theme={trip.themeId}
          data-mode={mode}
          className="relative h-36 overflow-hidden bg-hero"
        >
          <Scenery
            themeId={isThemeId(trip.themeId) ? trip.themeId : 'home'}
            className="absolute inset-0 size-full"
          />
          <span className="glass absolute end-3 top-3 rounded-pill px-3 py-1 text-xs font-bold text-text">
            {t(`role.${trip.role}`)}
          </span>
          {memory ? (
            <span className="glass absolute start-3 top-3 inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-bold text-text">
              <Images aria-hidden className="size-3.5" />
              {trip.status === 'archived' ? t('archived') : t('justEnded')}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3 p-4 sm:p-5">
          {trip.emoji ? (
            <span
              aria-hidden
              className="-mt-10 grid size-14 shrink-0 place-items-center rounded-pill bg-surface-raised text-3xl shadow-raised"
            >
              {trip.emoji}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-xl font-extrabold text-text">{title}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-text-muted">
              <CalendarDays aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{dates}</span>
            </p>
          </div>
          <ChevronRight
            aria-hidden
            className="size-5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100"
          />
        </div>
      </Link>
    </motion.li>
  );
}
