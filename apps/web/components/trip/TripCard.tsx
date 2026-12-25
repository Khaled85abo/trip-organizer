'use client';

import { CalendarDays, ChevronRight, Images } from 'lucide-react';
import { motion } from 'motion/react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { isThemeId, pickText, type ScenePlate } from '@trip-organizer/shared';
import { Scenery } from '@/components/art/Scenery';
import { Link } from '@/i18n/navigation';
import { useOptionalAppearance } from '@/lib/appearance/AppearanceProvider';
import { cx } from '@/lib/cx';
import { useFileUrls, type FileUrl } from '@/lib/files/urls';
import type { TripSummary } from '@/lib/parse/trips';

/** The plates a card tries, in order: the city on a fine day, summer first. */
const CARD_PLATES: ScenePlate[] = [
  'clear-day-summer',
  'bright-day-spring',
  'bright-day-autumn',
  'clear-day-winter',
];

/** Which of a scene set's plates a card shows: a fine day if the set has one, else any. */
export function cardPlate(files: FileUrl[] | undefined): FileUrl | undefined {
  for (const slot of CARD_PLATES) {
    const plate = files?.find((f) => f.slot === slot);
    if (plate) return plate;
  }
  return files?.[0];
}

/**
 * The trip's own picture over the theme's scenery: the organizer's cover
 * photo, else its city as its weather scene set paints it. The scenery shows
 * while it loads, and stays when there is neither or it fails to load.
 * Mounted only for trips that have one, so lists without a Parse session
 * (stories, tests) never ask for files.
 */
function TripPicture({ trip }: { trip: TripSummary }) {
  const cover = useFileUrls('Trip', trip.cover ? trip.id : null, 'thumb');
  const plates = useFileUrls('SceneSet', trip.sceneSetId, 'full');
  const [shown, setShown] = useState<string | null>(null);
  // Every picture that failed to load: the next one is tried, then the scenery.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const coverFile = cover.data?.[0];
  const file = coverFile && !failed.has(coverFile.url) ? coverFile : cardPlate(plates.data);
  if (!file || failed.has(file.url)) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
    <img
      src={file.url}
      alt=""
      loading="lazy"
      decoding="async"
      onLoad={() => setShown(file.url)}
      onError={() => setFailed((before) => new Set(before).add(file.url))}
      // A plate is tall, its skyline at 14–27 % of the height (docs/plans/weather-scenes.md#51):
      // the card's band frames it. A cover photo is framed on its middle.
      style={file === coverFile ? undefined : { objectPosition: '50% 16%' }}
      className={cx(
        'absolute inset-0 size-full object-cover transition-opacity duration-500',
        shown === file.url ? 'opacity-100' : 'opacity-0',
      )}
    />
  );
}

/**
 * A trip in the list. Its top shows the trip's own picture (its cover photo,
 * or its city's painted scene) and otherwise the theme's own scenery in the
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
          {trip.cover || trip.sceneSetId ? <TripPicture trip={trip} /> : null}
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
