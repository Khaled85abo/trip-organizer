'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { pickText } from '@trip-organizer/shared';
import type { MapPicture } from '@/lib/book/mapPicture';
import { pageLines } from '@/lib/book/pages';
import { QrCodeSvg } from '@/components/ui/QrCodeSvg';
import { cx } from '@/lib/cx';
import type { TripInfo } from '@/lib/parse/timeline';
import { Collage, Cover, MapImage, PlaceAndDates, Quote, ScenePicture } from './BookParts';
import { WHOLE, type BookData, type BookSpread } from './useBook';

/** How many lines of print go under a day's photos, at most, and on a page without photos. */
const BESIDE_PHOTOS = { first: 24, most: 44, rest: 78 };
const ALONE = { first: 78, most: 78, rest: 78 };

/** The book on paper: A4 pages in millimetres, a left and a right one for each day. */
export function BookPages({
  data,
  trip,
  pictures,
}: {
  data: BookData;
  trip: TripInfo;
  pictures: Record<string, MapPicture>;
}) {
  const t = useTranslations('book');
  const format = useFormatter();
  const whole = pictures[WHOLE];
  return (
    <div className="bg-[#ffffff] text-[3.9mm] text-[#141b34]">
      <div className="book-page">
        <Cover data={data} themeId={trip.themeId} className="size-full" />
      </div>
      {data.spreads.map((spread) => (
        <DayPages key={spread.date} spread={spread} trip={trip} picture={pictures[spread.date]} />
      ))}
      <div className="book-page flex flex-col gap-[6mm] p-[14mm]">
        <p className="text-[9mm] font-extrabold">{t('whole')}</p>
        {whole ? <MapImage picture={whole} label={t('whole')} className="text-[4.4mm]" /> : null}
        <p className="text-[4.6mm] leading-relaxed">
          {t('with', { names: format.list(data.names) })}
        </p>
      </div>
      {data.songs.length || data.playlist ? <SongsPage data={data} /> : null}
    </div>
  );
}

/** What was played on the way (docs/plans/in-good-company.md, section 4). */
function SongsPage({ data }: { data: BookData }) {
  const t = useTranslations('soundtrack');
  const { songs, playlist } = data;
  return (
    <div className="book-page flex flex-col gap-[6mm] p-[14mm]">
      <p className="text-[9mm] font-extrabold">{t('title')}</p>
      <ol className="flex flex-col gap-[2.2mm] text-[4.4mm]">
        {songs.map((song) => (
          <li key={song.id} className="flex items-baseline gap-[2mm]">
            <span className="min-w-0 truncate">
              <bdi className="font-bold">{song.title}</bdi>
              {song.artist ? (
                <>
                  {' · '}
                  <bdi>{song.artist}</bdi>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
      {playlist ? (
        <div className="mt-auto flex items-center gap-[5mm]">
          <div className="w-[34mm] shrink-0">
            <QrCodeSvg payload={playlist.url} label={t('playlist')} />
          </div>
          <p className="text-[4.4mm] leading-snug">{t('scan', { service: playlist.service })}</p>
        </div>
      ) : null}
    </div>
  );
}

function DayPages({
  spread,
  trip,
  picture,
}: {
  spread: BookSpread;
  trip: TripInfo;
  picture: MapPicture | undefined;
}) {
  const t = useTranslations('book');
  const locale = useLocale();
  const format = useFormatter();
  const lines = spread.lines.filter((l) => !l.out);
  const pages = pageLines(lines, spread.photos.length ? BESIDE_PHOTOS : ALONE);
  const steps = spread.steps.slice(0, 24);
  const question = t(`questions.${lines[0]?.question ?? spread.question}`);
  return (
    <>
      <div className="book-page flex flex-col">
        <ScenePicture
          url={spread.plateUrl}
          themeId={trip.themeId}
          className="min-h-[40mm] flex-1"
        />
        <div className="flex flex-col gap-[5mm] px-[14mm] pb-[12mm] pt-[8mm]">
          <div>
            <p className="font-bold uppercase tracking-[0.14em] text-primary">
              {t('day', { n: spread.n })}
            </p>
            <p className="text-[9mm] font-extrabold leading-tight">
              {format.dateTime(new Date(`${spread.date}T12:00:00Z`), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              })}
            </p>
          </div>
          <ol className={cx('gap-x-[8mm]', steps.length > 6 && 'columns-2')}>
            {steps.map(({ id, n, activity }) => (
              <li
                key={id}
                className="flex min-h-[7mm] break-inside-avoid items-start gap-[2.5mm] pb-[1.6mm]"
              >
                <span
                  className={cx(
                    'mt-[0.2mm] grid size-[5.4mm] shrink-0 place-items-center rounded-full text-[3mm] font-extrabold',
                    n ? 'bg-primary text-on-primary' : 'border border-[#9aa3b2]',
                  )}
                >
                  {n}
                </span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="font-semibold">{pickText(activity.title, locale)}</span>
                  <span className="block text-[3.3mm] text-[#4a5568]">
                    {[
                      activity.allDay
                        ? null
                        : format.dateTime(new Date(activity.startAt), {
                            timeStyle: 'short',
                            timeZone: trip.timeZone,
                          }),
                      activity.location?.name,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </li>
            ))}
          </ol>
          {picture ? (
            <MapImage
              picture={picture}
              label={t('mapOf', { n: spread.n })}
              className="text-[4.2mm]"
            />
          ) : null}
        </div>
      </div>
      {spread.photos.length || lines.length
        ? pages.map((page, i) => (
            <div key={i} className="book-page flex flex-col gap-[7mm] p-[14mm]">
              {i === 0 && spread.photos.length ? (
                <Collage photos={spread.photos} className="min-h-0 flex-1" />
              ) : null}
              {page.length ? (
                <div className="flex flex-col gap-[4mm]">
                  <p className="text-[6mm] font-extrabold text-primary">{question}</p>
                  <div className="columns-2 gap-x-[8mm] text-[4.2mm]">
                    {page.map((line) => (
                      <Quote key={line.id} line={line} className="break-inside-avoid pb-[4mm]" />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ))
        : null}
    </>
  );
}

/** The poster: one page that is the map, with the trip's name under it. */
export function PosterPage({
  data,
  picture,
  large,
}: {
  data: BookData;
  picture: MapPicture;
  /** A3 rather than A4: everything grows with the paper. */
  large: boolean;
}) {
  return (
    <div
      className="flex flex-col overflow-hidden bg-[#ffffff] text-[#141b34]"
      style={
        large
          ? { width: '297mm', height: '419.8mm', padding: '14mm', fontSize: '6mm' }
          : { width: '210mm', height: '296.8mm', padding: '10mm', fontSize: '4.24mm' }
      }
    >
      <MapImage picture={picture} label={data.title} className="text-[1.1em]" />
      <div className="flex flex-1 flex-col items-center justify-center gap-[0.4em] text-center">
        <p className="text-balance text-[2.6em] font-extrabold leading-tight">
          <bdi>{data.title}</bdi>
        </p>
        <p className="text-[1.1em] text-[#4a5568]">
          <PlaceAndDates data={data} />
        </p>
      </div>
    </div>
  );
}
