'use client';

import { Heart, Pencil, Printer, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import {
  utcToZonedDate,
  type BookLine,
  type BookPhoto,
  type PhotoOut,
  type TripBook as Book,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { PrintSheet } from '@/components/ui/PrintSheet';
import { SecureImage } from '@/components/ui/SecureImage';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import type { MapPicture } from '@/lib/book/mapPicture';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { bookKey, useMyDayLines, useTripBook } from '@/lib/parse/prepared';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { isolate } from '@/lib/text/bidi';
import { BookPages, PosterPage } from './BookPages';
import { Collage, Cover, MapImage, Quote, ScenePicture } from './BookParts';
import { LineForm } from './LineForm';
import { useBookData, useMapPictures, WHOLE, type BookData, type BookSpread } from './useBook';

/** The map of a day, and the poster's: how large its names are, and how sharp it prints. */
const DAY_MAP = { width: 700, height: 380, ratio: 3 };
const POSTER = {
  a4: { width: 760, height: 950, ratio: 3 },
  a3: { width: 760, height: 950, ratio: 4 },
} as const;
type Paper = keyof typeof POSTER;

/**
 * The trip book (docs/plans/well-prepared.md, section 7): until the last
 * evening the member's own lines, then a cover and a part for each day, to
 * read here and to print or save as PDF.
 */
export function TripBook({ tripId }: { tripId: string }) {
  const te = useTranslations();
  const { data: timeline } = useTimeline(tripId);
  const { data: book, error } = useTripBook(tripId);
  if (error && !book) return <EmptyState title={te(errorKey(error) as 'errors.GENERIC')} />;
  if (!book || !timeline) return <Skeleton className="h-96 rounded-card" />;
  return book.open ? (
    <Open timeline={timeline} book={book} />
  ) : (
    <Before timeline={timeline} book={book} />
  );
}

function Before({ timeline, book }: { timeline: Timeline; book: Book }) {
  const t = useTranslations('book');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { trip } = timeline;
  const opens = new Date(book.opensAt);
  const today = utcToZonedDate(now, trip.timeZone);
  const sofar = book.days.filter((d) => d.date <= today);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHero art="camera" title={t('title')} tagline={t('tagline')} />
      <div className="card flex flex-col gap-2 p-4 sm:p-5">
        <p className="text-lg font-bold text-text">
          {t('opensAt', {
            date: format.dateTime(opens, { dateStyle: 'full', timeZone: trip.timeZone }),
            time: format.dateTime(opens, { timeStyle: 'short', timeZone: trip.timeZone }),
          })}
        </p>
        <p className="text-text-muted">{t('opensHint')}</p>
        <HeartLink tripId={trip.id} />
      </div>
      {sofar.length ? (
        <section aria-labelledby="mine" className="flex flex-col gap-3">
          <SectionHeading id="mine" title={t('yourLines')} hint={t('yourLinesHint')} />
          {sofar.map((day) => (
            <div key={day.date} className="card flex flex-col gap-3 p-4 sm:p-5">
              <p className="text-sm font-bold uppercase tracking-wider text-text-muted">
                {t('day', { n: book.days.indexOf(day) + 1 })}
              </p>
              <MyLine timeline={timeline} day={day} />
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}

const HeartLink = ({ tripId }: { tripId: string }) => {
  const t = useTranslations('book');
  return (
    <Link
      href={`/trips/${tripId}/photos`}
      className="inline-flex min-h-11 items-center gap-2 self-start font-bold text-primary underline"
    >
      <Heart aria-hidden className="size-4" />
      {t('toPhotos')}
    </Link>
  );
};

/** The member's own line of a day: to write, to change, to take back. */
function MyLine({
  timeline,
  day,
}: {
  timeline: Timeline;
  day: Pick<Book['days'][number], 'date' | 'question' | 'lines'>;
}) {
  const t = useTranslations('book');
  const [editing, setEditing] = useState(false);
  const { data: mine } = useMyDayLines(timeline.trip.id);
  const line = day.lines.find((l) => l.mine);
  const writable = timeline.trip.status !== 'archived';
  if (editing)
    return (
      <LineForm
        tripId={timeline.trip.id}
        day={day.date}
        question={line?.question ?? day.question}
        line={
          line
            ? {
                id: line.id,
                text: line.text,
                // Signed or not, as it was: the book shows no name where there is none.
                named: mine?.find((l) => l.id === line.id)?.named ?? line.name !== null,
              }
            : undefined
        }
        onDone={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {line ? (
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{t(`questions.${line.question}`)}</p>
          <Quote line={line} className="text-text" />
          {line.out ? <p className="text-sm text-text-muted">{t('leftOut')}</p> : null}
        </div>
      ) : (
        <p className="min-w-0 font-semibold text-text">{t(`questions.${day.question}`)}</p>
      )}
      {writable ? (
        <Button variant="secondary" onClick={() => setEditing(true)}>
          <Pencil aria-hidden className="size-4" />
          {t(line ? 'change' : 'write')}
        </Button>
      ) : line ? (
        <TakeBack tripId={timeline.trip.id} lineId={line.id} />
      ) : null}
    </div>
  );
}

/** From an archived trip a line can still be taken back, though not changed. */
function TakeBack({ tripId, lineId }: { tripId: string; lineId: string }) {
  const t = useTranslations('book');
  const remove = useCloud<{ lineId: string }>('deleteDayLine', [bookKey(tripId)]);
  return (
    <Button variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate({ lineId })}>
      {t('takeBack')}
    </Button>
  );
}

function Open({ timeline, book }: { timeline: Timeline; book: Book }) {
  const t = useTranslations('book');
  const ts = useTranslations('soundtrack');
  const te = useTranslations();
  const { trip } = timeline;
  const root = useRef<HTMLDivElement>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [printing, setPrinting] = useState(false);
  const data = useBookData(timeline, book);
  // The way is drawn in the trip's colour, as paper shows it: in the light.
  const probe = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = probe.current;
    if (!el) return;
    const frame = requestAnimationFrame(() =>
      setColour(getComputedStyle(el).getPropertyValue('--color-primary').trim() || '#2F80ED'),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  const maps = useMapPictures(data.jobs, DAY_MAP, {
    enabled: data.jobsReady && colour !== null,
    lineColour: colour ?? '#2F80ED',
  });
  const leave = useCloud<{ photoId: string; out: boolean } | { lineId: string; out: boolean }>(
    'leaveOutOfBook',
    [bookKey(trip.id)],
  );
  const organizer = timeline.me.isOrganizer;
  return (
    <div ref={root} className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <span ref={probe} hidden data-theme={trip.themeId} data-mode="light" />
      <PageHero
        art="camera"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          organizer ? (
            <Button
              variant="secondary"
              aria-pressed={choosing}
              onClick={() => setChoosing((c) => !c)}
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              {t(choosing ? 'chosen' : 'choose')}
            </Button>
          ) : undefined
        }
      />
      <section
        aria-label={t('printTitle')}
        className="card flex flex-col items-center gap-5 p-4 sm:flex-row sm:gap-8 sm:p-6"
      >
        <Cover
          data={data}
          themeId={trip.themeId}
          className="aspect-[210/297] w-44 shrink-0 rounded-control shadow-raised"
        />
        <div className="flex flex-col gap-3">
          <SectionHeading title={t('printTitle')} hint={t('printHint')} className="px-0" />
          <Button
            size="lg"
            className="self-start"
            disabled={!maps.done || printing}
            onClick={() => setPrinting(true)}
          >
            <Printer aria-hidden className="size-5" />
            {t('print')}
          </Button>
          {!maps.done ? (
            <p role="status" className="text-sm text-text-muted">
              {t('drawing')}
            </p>
          ) : null}
        </div>
      </section>
      {leave.error ? (
        <Notice tone="danger">{te(errorKey(leave.error) as 'errors.GENERIC')}</Notice>
      ) : null}
      {data.spreads.map((spread) => (
        <DayPart
          key={spread.date}
          spread={spread}
          timeline={timeline}
          picture={maps.pictures[spread.date]}
          drawing={!maps.done}
          onLeave={
            choosing
              ? (what) =>
                  leave.mutate('photoId' in what ? what : { lineId: what.lineId, out: what.out })
              : null
          }
        />
      ))}
      <Whole data={data} timeline={timeline} picture={maps.pictures[WHOLE]} colour={colour} />
      {data.songs.length ? (
        <section aria-labelledby="book-songs" className="flex flex-col gap-3">
          <SectionHeading
            id="book-songs"
            title={ts('title')}
            action={
              <Link
                href={`/trips/${trip.id}/soundtrack`}
                className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-4"
              >
                {ts('all')}
              </Link>
            }
          />
          <ul className="card grid gap-x-6 gap-y-1.5 p-4 sm:grid-cols-2 sm:p-6">
            {data.songs.map((song) => (
              <li key={song.id} className="truncate">
                <bdi className="font-bold">{song.title}</bdi>
                {song.artist ? (
                  <span className="text-text-muted"> · {isolate(song.artist)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {book.photosOut.length ? (
        <PhotosOut tripId={trip.id} photos={book.photosOut} onBack={leave.mutate} />
      ) : null}
      <HeartLink tripId={trip.id} />
      {printing ? (
        <PrintSheet themeId={trip.themeId} paper="book" onPrinted={() => setPrinting(false)}>
          <BookPages data={data} trip={trip} pictures={maps.pictures} />
        </PrintSheet>
      ) : null}
    </div>
  );
}

type Leave = (what: { photoId: string; out: boolean } | { lineId: string; out: boolean }) => void;

function DayPart({
  spread,
  timeline,
  picture,
  drawing,
  onLeave,
}: {
  spread: BookSpread;
  timeline: Timeline;
  picture: MapPicture | undefined;
  drawing: boolean;
  /** Set while the organizers choose what the book shows. */
  onLeave: Leave | null;
}) {
  const t = useTranslations('book');
  const format = useFormatter();
  const others = spread.lines.filter((l) => !l.mine || (onLeave && !l.out));
  const id = `day-${spread.date}`;
  const portrait =
    spread.photos.length !== 1 || (spread.photos[0]!.height ?? 0) > (spread.photos[0]!.width ?? 1);
  return (
    <section aria-labelledby={id} className="card flex flex-col overflow-hidden p-0">
      <ScenePicture
        url={spread.plateUrl}
        themeId={timeline.trip.themeId}
        className="h-40 sm:h-56"
      />
      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-primary">
            {t('day', { n: spread.n })}
          </p>
          <h3 id={id} className="text-2xl font-extrabold text-text sm:text-3xl">
            {format.dateTime(new Date(`${spread.date}T12:00:00Z`), {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            })}
          </h3>
        </div>
        {spread.photos.length ? (
          <Collage
            photos={spread.photos}
            className={portrait ? 'aspect-[4/5] sm:aspect-square' : 'aspect-[4/3]'}
            over={
              onLeave
                ? (photo) => (
                    <LeavePhoto
                      photo={photo}
                      onLeave={() => onLeave({ photoId: photo.id, out: true })}
                    />
                  )
                : undefined
            }
          />
        ) : (
          <p className="text-text-muted">{t('noPhotos')}</p>
        )}
        {others.length ? (
          <div className="flex flex-col gap-3">
            <p className="text-lg font-extrabold text-primary">
              {t(`questions.${others[0]!.question}`)}
            </p>
            <ul className="flex flex-col gap-3">
              {others.map((line) => (
                <LineRow key={line.id} line={line} onLeave={onLeave} />
              ))}
            </ul>
          </div>
        ) : null}
        {timeline.trip.status !== 'archived' || spread.lines.some((l) => l.mine) ? (
          <div className="rounded-control bg-surface-sunken/70 p-4">
            <MyLine timeline={timeline} day={spread} />
          </div>
        ) : null}
        {picture ? (
          <MapImage
            picture={picture}
            label={t('mapOf', { n: spread.n })}
            className="text-sm text-text"
          />
        ) : drawing && spread.steps.some((s) => s.n) ? (
          <Skeleton className="aspect-[700/380] rounded-control" />
        ) : null}
      </div>
    </section>
  );
}

function LeavePhoto({ photo, onLeave }: { photo: BookPhoto; onLeave: () => void }) {
  const t = useTranslations('book');
  return (
    <>
      {photo.hearts ? (
        <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-pill bg-[#000000a6] px-2 py-0.5 text-xs font-bold text-[#ffffff]">
          <Heart aria-hidden className="size-3 fill-current" />
          <span className="sr-only">{t('hearts', { count: photo.hearts })}</span>
          <span aria-hidden>{photo.hearts}</span>
        </span>
      ) : null}
      <button
        type="button"
        onClick={onLeave}
        aria-label={t('leavePhoto')}
        className="absolute inset-x-2 bottom-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-pill bg-[#ffffffeb] px-3 text-sm font-bold text-[#141b34] shadow-card"
      >
        <X aria-hidden className="size-4 shrink-0" />
        {t('leaveOut')}
      </button>
    </>
  );
}

function LineRow({ line, onLeave }: { line: BookLine; onLeave: Leave | null }) {
  const t = useTranslations('book');
  return (
    <li className="flex items-start justify-between gap-3">
      <div className={cx('min-w-0', line.out && 'opacity-60')}>
        <Quote line={line} className="text-lg text-text" />
        {line.out ? <p className="text-sm text-text-muted">{t('notInBook')}</p> : null}
      </div>
      {onLeave ? (
        <Button
          variant="ghost"
          className="shrink-0"
          onClick={() => onLeave({ lineId: line.id, out: !line.out })}
        >
          {t(line.out ? 'putBack' : 'leaveOut')}
        </Button>
      ) : null}
    </li>
  );
}

/** The whole way on one map, and the same as a poster. */
function Whole({
  data,
  timeline,
  picture,
  colour,
}: {
  data: BookData;
  timeline: Timeline;
  picture: MapPicture | undefined;
  colour: string | null;
}) {
  const t = useTranslations('book');
  const [paper, setPaper] = useState<Paper>('a4');
  const [asked, setAsked] = useState<Paper | null>(null);
  const jobs = asked ? data.jobs.filter((j) => j.id === WHOLE) : [];
  const poster = useMapPictures(jobs, POSTER[asked ?? 'a4'], {
    enabled: asked !== null && colour !== null,
    lineColour: colour ?? '#2F80ED',
  });
  const drawn = asked ? poster.pictures[WHOLE] : undefined;
  if (!picture) return null;
  return (
    <section aria-labelledby="whole" className="flex flex-col gap-4">
      <SectionHeading id="whole" title={t('whole')} hint={t('wholeHint')} />
      <div className="card flex flex-col gap-5 p-4 sm:p-6">
        <MapImage picture={picture} label={t('whole')} className="text-sm text-text" />
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedControl
            label={t('paperSize')}
            value={paper}
            onChange={setPaper}
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'a3', label: 'A3' },
            ]}
          />
          <Button variant="secondary" disabled={asked !== null} onClick={() => setAsked(paper)}>
            <Printer aria-hidden className="size-4" />
            {t('printPoster')}
          </Button>
          {asked && !drawn && !poster.done ? (
            <p role="status" className="text-sm text-text-muted">
              {t('drawing')}
            </p>
          ) : null}
        </div>
        {asked && !drawn && poster.done ? <Notice tone="danger">{t('noMap')}</Notice> : null}
      </div>
      {asked && drawn ? (
        <PrintSheet
          themeId={timeline.trip.themeId}
          paper={`poster-${asked}`}
          onPrinted={() => setAsked(null)}
        >
          <PosterPage data={data} picture={drawn} large={asked === 'a3'} />
        </PrintSheet>
      ) : null}
    </section>
  );
}

/** What is not in the book, and who can put it back: whoever took it out. */
function PhotosOut({
  tripId,
  photos,
  onBack,
}: {
  tripId: string;
  photos: PhotoOut[];
  onBack: Leave;
}) {
  const t = useTranslations('book');
  const allow = useCloud<{ photoId: string; out: boolean }>('keepPhotoOut', [bookKey(tripId)]);
  return (
    <section aria-labelledby="out" className="flex flex-col gap-3">
      <SectionHeading id="out" title={t('notInBook')} hint={t('notInBookHint')} />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map(({ photoId, by }) => (
          <li key={photoId} className="card flex flex-col gap-2 overflow-hidden p-2">
            <SecureImage
              objectClass="Photo"
              objectId={photoId}
              alt={t('photo')}
              className="aspect-square rounded-control"
            />
            {by === 'member' ? (
              <p className="px-1 text-sm text-text-muted">{t('someoneAsked')}</p>
            ) : (
              <Button
                variant="ghost"
                onClick={() =>
                  by === 'me'
                    ? allow.mutate({ photoId, out: false })
                    : onBack({ photoId, out: false })
                }
              >
                <RotateCcw aria-hidden className="size-4" />
                {t('putBack')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
