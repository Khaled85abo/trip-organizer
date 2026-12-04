'use client';

import { CalendarDays } from 'lucide-react';
import { motion } from 'motion/react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import { Badge } from '@/components/ui/Badge';
import { Link } from '@/i18n/navigation';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';
import type { TripSummary } from '@/lib/parse/trips';

/**
 * A trip in the list. Its header strip is rendered in the trip's own theme, so
 * every trip is recognisable before you open it.
 */
export function TripCard({ trip }: { trip: TripSummary }) {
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
    <motion.li layout layoutId={`trip-card-${trip.id}`} className="list-none">
      <Link
        href={`/trips/${trip.id}`}
        aria-label={t('open', { title })}
        className="card block overflow-hidden p-0 transition-transform duration-200 hover:-translate-y-0.5"
      >
        <div data-theme={trip.themeId} data-mode={mode} className="relative h-24 bg-hero">
          {trip.emoji ? (
            <span aria-hidden className="absolute bottom-3 start-4 text-4xl drop-shadow">
              {trip.emoji}
            </span>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-xl text-text">{title}</h3>
            <Badge tone={trip.role === 'member' ? 'neutral' : 'primary'}>
              {t(`role.${trip.role}`)}
            </Badge>
          </div>
          <p className="flex items-center gap-2 text-sm text-text-muted">
            <CalendarDays aria-hidden className="size-4" />
            <span>{dates}</span>
          </p>
        </div>
      </Link>
    </motion.li>
  );
}
