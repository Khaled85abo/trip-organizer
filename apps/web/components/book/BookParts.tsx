'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { isThemeId, type BookLine, type BookPhoto } from '@trip-organizer/shared';
import { Scenery } from '@/components/art/Scenery';
import { collage } from '@/lib/book/pages';
import type { MapPicture } from '@/lib/book/mapPicture';
import { cx } from '@/lib/cx';
import { useFileUrls } from '@/lib/files/urls';
import type { BookData } from './useBook';

/**
 * What the trip book is made of, on the screen and on paper
 * (docs/plans/well-prepared.md, section 7). Pictures load at once, not when
 * scrolled to: a printed page is never scrolled.
 */

/** A painted scene is tall, its skyline near the top (docs/plans/weather-scenes.md#51). */
const PLATE_IN_A_BAND = { objectPosition: '50% 16%' };

/** The day's painted scene, or the theme's own landscape. */
export function ScenePicture({
  url,
  themeId,
  className,
}: {
  url: string | null;
  themeId: string;
  className?: string;
}) {
  return (
    <div aria-hidden className={cx('relative overflow-hidden bg-hero', className)}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
        <img src={url} alt="" className="size-full object-cover" style={PLATE_IN_A_BAND} />
      ) : (
        <Scenery
          themeId={isThemeId(themeId) ? themeId : 'home'}
          className="absolute inset-0 size-full"
        />
      )}
    </div>
  );
}

function Photo({ photo, className }: { photo: BookPhoto; className?: string }) {
  const { data, isPending } = useFileUrls('Photo', photo.id, 'full');
  const t = useTranslations('book');
  const file = data?.[0];
  if (!file)
    return (
      <span
        data-waiting={isPending || undefined}
        className={cx('block bg-surface-sunken', className)}
      />
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
    <img
      src={file.url}
      alt={photo.caption ?? t('photo')}
      className={cx('object-cover', className)}
      style={{ backgroundColor: file.dominant }}
    />
  );
}

/** Up to six photos of a day, laid out by how many there are. */
export function Collage({
  photos,
  className,
  over,
}: {
  photos: BookPhoto[];
  className?: string;
  /** What lies on a photo: the organizers' *Leave out*. */
  over?: (photo: BookPhoto) => ReactNode;
}) {
  const layout = collage[photos.length];
  if (!layout) return null;
  return (
    <ul
      className={cx('grid gap-[2%]', className)}
      style={{
        gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {photos.map((photo, i) => (
        <li
          key={photo.id}
          className={cx('relative min-h-0 overflow-hidden rounded-[0.6rem]', layout.spans[i])}
        >
          <Photo photo={photo} className="absolute inset-0 size-full" />
          {photo.caption && !over ? (
            <span
              dir="auto"
              className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#000000a6] to-transparent px-3 pb-1.5 pt-6 text-start text-xs font-semibold text-[#ffffff]"
            >
              {photo.caption}
            </span>
          ) : null}
          {over?.(photo)}
        </li>
      ))}
    </ul>
  );
}

/** What somebody wrote, and who, if they want that known. */
export function Quote({ line, className }: { line: BookLine; className?: string }) {
  return (
    <figure className={cx('flex flex-col', className)}>
      <blockquote className="font-semibold leading-snug">
        <bdi>{line.text}</bdi>
      </blockquote>
      {line.name ? (
        <figcaption className="text-[0.85em] text-text-muted">
          <bdi>{line.name}</bdi>
        </figcaption>
      ) : null}
    </figure>
  );
}

/** A drawn map with its numbers on top as text: sharp at every size. */
export function MapImage({
  picture,
  label,
  className,
}: {
  picture: MapPicture;
  label: string;
  className?: string;
}) {
  return (
    <figure className={cx('flex flex-col', className)}>
      <div className="relative overflow-hidden rounded-[0.6rem]" dir="ltr">
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn on this device */}
        <img src={picture.src} alt={label} className="block w-full" />
        {picture.marks.map((mark) => (
          <span
            key={`${mark.x}:${mark.y}`}
            aria-hidden
            className="absolute flex h-[1.7em] min-w-[1.7em] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#ffffff] bg-primary px-[0.35em] text-[0.8em] font-extrabold leading-none whitespace-nowrap text-on-primary shadow-card"
            style={{ left: `${mark.x}%`, top: `${mark.y}%` }}
          >
            {mark.label}
          </span>
        ))}
      </div>
      {picture.credits ? (
        <figcaption className="pt-[0.2em] text-end text-[0.6em] text-text-muted" dir="ltr">
          {picture.credits}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** Each in its own direction: a Swedish island beside an Arabic date. */
export function PlaceAndDates({ data }: { data: Pick<BookData, 'place' | 'dates'> }) {
  return (
    <>
      {data.place ? (
        <>
          <bdi>{data.place}</bdi>
          {' · '}
        </>
      ) : null}
      <bdi>{data.dates}</bdi>
    </>
  );
}

/** The first page. Measured by its own width, so it is the same on a phone and on paper. */
export function Cover({
  data,
  themeId,
  className,
}: {
  data: BookData;
  themeId: string;
  className?: string;
}) {
  const t = useTranslations('book');
  const locale = useLocale();
  const long = data.title.length > 28;
  return (
    <div className={cx('@container overflow-hidden bg-[#ffffff] text-[#141b34]', className)}>
      <div className="flex size-full flex-col">
        <div
          className="relative min-h-0 flex-1 overflow-hidden bg-hero"
          data-waiting={data.coverWaiting || undefined}
        >
          {data.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed, expiring URLs from our own file store
            <img
              src={data.coverUrl}
              alt=""
              className="size-full object-cover"
              style={data.coverIsPlate ? { objectPosition: '50% 10%' } : undefined}
            />
          ) : (
            <Scenery
              themeId={isThemeId(themeId) ? themeId : 'home'}
              className="absolute inset-0 size-full"
            />
          )}
        </div>
        <div className="flex flex-col gap-[2cqw] px-[8cqw] py-[7cqw]">
          <p className="text-[2.6cqw] font-bold uppercase tracking-[0.18em] text-primary">
            {t('title')}
          </p>
          <p
            lang={locale}
            className={cx(
              'text-balance font-extrabold leading-[1.05]',
              long ? 'text-[8cqw]' : 'text-[11cqw]',
            )}
          >
            <bdi>{data.title}</bdi>
          </p>
          <p className="text-[3.4cqw] text-[#4a5568]">
            <PlaceAndDates data={data} />
          </p>
        </div>
      </div>
    </div>
  );
}
