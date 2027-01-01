'use client';

import { useQueryClient } from '@tanstack/react-query';
import { BookImage, BookX, Download, Eye, EyeOff, ImagePlus, Play, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { pickText, toLanguage } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { UploadButton } from '@/components/files/UploadButton';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { useFileUrls } from '@/lib/files/urls';
import { cloud, errorKey, useCloud } from '@/lib/parse/cloud';
import { publicEnv } from '@/lib/env';
import { photosKey, usePhotos, type PhotoItem } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { bookKey, useTripBook } from '@/lib/parse/prepared';
import { useTimeline } from '@/lib/parse/timeline';
import { HeartButton } from './HeartButton';

/**
 * The trip's photos and videos (docs/04-features.md#photos-and-videos):
 * everyone adds them, per activity or for the trip; organizers can hide one.
 * Location data is removed on upload, full-quality originals are kept for
 * download, and every file is served through a short-lived signed URL. The
 * whole wall downloads as one ZIP, for keeping long after the trip.
 */
export function PhotoWall({ tripId }: { tripId: string }) {
  const t = useTranslations('photos');
  const tr = useTranslations();
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const { data: timeline } = useTimeline(tripId);
  const { data: photos, isPending } = usePhotos(tripId);
  const [filter, setFilter] = useState<string>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const titleOf = useMemo(
    () => new Map(timeline?.activities.map((a) => [a.id, pickText(a.title, locale)]) ?? []),
    [timeline, locale],
  );
  const nameOf = useMemo(
    () => new Map(timeline?.roster.map((m) => [m.id, m.displayName]) ?? []),
    [timeline],
  );

  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  const all = photos ?? [];
  const withPhotos = [...new Set(all.map((p) => p.activityId).filter(Boolean))] as string[];
  const shown = filter === 'all' ? all : all.filter((p) => p.activityId === filter);
  const open = all.find((p) => p.id === openId) ?? null;

  const add = async ({ uploadId }: { uploadId: string }) => {
    setError(null);
    try {
      await cloud(
        'addPhoto',
        { tripId, uploadId, ...(filter !== 'all' ? { activityId: filter } : {}) },
        sessionToken,
      );
      await queryClient.invalidateQueries({ queryKey: photosKey(tripId) });
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    }
  };

  const upload = (
    <UploadButton
      tripId={tripId}
      purpose="photo"
      media
      multiple
      variant="primary"
      label={t('add')}
      icon={<ImagePlus aria-hidden className="size-4" />}
      onUploaded={add}
    />
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-3xl font-extrabold">{t('title')}</h2>
          <p className="text-text-muted">{t('count', { count: all.length })}</p>
        </div>
        {all.length ? (
          <div className="flex flex-wrap items-start gap-2">
            <DownloadAll tripId={tripId} />
            {upload}
          </div>
        ) : null}
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {withPhotos.length ? (
        <div
          role="group"
          aria-label={t('filter')}
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
        >
          {['all', ...withPhotos].map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={cx(
                'min-h-11 shrink-0 rounded-pill px-4 text-sm font-semibold',
                filter === id ? 'bg-primary text-on-primary shadow-card' : 'glass text-text',
              )}
            >
              {id === 'all' ? t('all') : titleOf.get(id)}
            </button>
          ))}
        </div>
      ) : null}

      {!all.length ? (
        <EmptyState
          illustration={<ModuleArt kind="camera" live />}
          tone="rose"
          title={t('emptyTitle')}
          body={t('emptyBody')}
        >
          {upload}
        </EmptyState>
      ) : (
        <ul className="columns-2 gap-3 sm:columns-3 lg:columns-4">
          {shown.map((photo) => {
            const name = (photo.uploaderId && nameOf.get(photo.uploaderId)) || '';
            return (
              <li key={photo.id} className="relative mb-3 break-inside-avoid">
                <button
                  type="button"
                  onClick={() => setOpenId(photo.id)}
                  aria-label={
                    photo.caption ??
                    (photo.mediaType === 'video' ? t('videoBy', { name }) : t('photoBy', { name }))
                  }
                  className="group relative block w-full overflow-hidden rounded-[1.25rem] shadow-card"
                >
                  <span
                    className="block"
                    style={{
                      aspectRatio:
                        photo.file?.width && photo.file.height
                          ? `${photo.file.width} / ${photo.file.height}`
                          : '4 / 3',
                    }}
                  >
                    <SecureImage
                      objectClass="Photo"
                      objectId={photo.id}
                      variant="thumb"
                      alt=""
                      className={cx(
                        'size-full transition-transform duration-300 group-hover:scale-[1.03]',
                        photo.hidden && 'opacity-50',
                      )}
                    />
                  </span>
                  {photo.mediaType === 'video' ? (
                    <>
                      <span
                        aria-hidden
                        className="absolute inset-0 grid place-items-center text-[#FFFFFF]"
                      >
                        <span className="grid size-12 place-items-center rounded-pill bg-[#00000059] backdrop-blur-sm">
                          <Play className="ms-0.5 size-6" fill="currentColor" />
                        </span>
                      </span>
                      {photo.file?.durationSec ? (
                        <span className="absolute end-2 top-2 rounded-pill bg-[#000000a6] px-2 py-0.5 text-xs font-bold tabular-nums text-[#FFFFFF]">
                          {clock(photo.file.durationSec)}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                  {photo.hidden ? (
                    <span className="glass absolute start-2 top-2 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold text-text">
                      <EyeOff aria-hidden className="size-3.5" />
                      {t('hidden')}
                    </span>
                  ) : null}
                  {photo.caption ? (
                    <span
                      dir="auto"
                      className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#000000a6] to-transparent pb-2.5 pe-14 ps-3 pt-6 text-start text-sm font-semibold text-[#FFFFFF]"
                    >
                      {photo.caption}
                    </span>
                  ) : null}
                </button>
                {photo.mediaType === 'photo' ? (
                  <HeartButton
                    photo={photo}
                    tripId={tripId}
                    memberId={timeline.me.memberId}
                    className="absolute bottom-0.5 end-1"
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {open ? (
        <Lightbox
          key={open.id}
          photo={open}
          tripId={tripId}
          uploader={(open.uploaderId && nameOf.get(open.uploaderId)) || ''}
          activity={open.activityId ? (titleOf.get(open.activityId) ?? null) : null}
          memberId={timeline.me.memberId}
          organizer={timeline.me.isOrganizer}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </div>
  );
}

function Lightbox({
  photo,
  tripId,
  uploader,
  activity,
  memberId,
  organizer,
  onClose,
}: {
  photo: PhotoItem;
  tripId: string;
  uploader: string;
  activity: string | null;
  memberId: string;
  organizer: boolean;
  onClose: () => void;
}) {
  const mine = photo.uploaderId === memberId;
  const t = useTranslations('photos');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const [caption, setCaption] = useState(photo.caption ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (name: string, params: Record<string, unknown>, close = false) => {
    setBusy(true);
    setError(null);
    try {
      await cloud(name, params, sessionToken);
      await queryClient.invalidateQueries({ queryKey: photosKey(tripId) });
      if (close) onClose();
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={
        photo.caption ??
        (photo.mediaType === 'video'
          ? t('videoBy', { name: uploader })
          : t('photoBy', { name: uploader }))
      }
      description={[
        uploader,
        activity,
        Math.abs(now.getTime() - Date.parse(photo.takenAt)) < 7 * 24 * 3600_000
          ? format.relativeTime(new Date(photo.takenAt), now)
          : format.dateTime(new Date(photo.takenAt), { dateStyle: 'long', timeStyle: 'short' }),
      ]
        .filter(Boolean)
        .join(' · ')}
      closeLabel={tc('close')}
      size="lg"
    >
      <div className="flex flex-col gap-4">
        {photo.mediaType === 'video' ? (
          <VideoPlayer photo={photo} label={photo.caption ?? t('videoBy', { name: uploader })} />
        ) : (
          <SecureImage
            objectClass="Photo"
            objectId={photo.id}
            variant="full"
            alt={photo.caption ?? t('photoBy', { name: uploader })}
            className="max-h-[60dvh] min-h-48 w-full rounded-control bg-surface-sunken"
            imgClassName="object-contain"
          />
        )}
        {photo.processing === 'transcode' ? (
          <p className="text-sm text-text-muted">{t('converting')}</p>
        ) : null}
        {mine ? (
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run('updatePhoto', { photoId: photo.id, caption });
            }}
          >
            <Field label={t('caption')} className="flex-1">
              <TextInput
                value={caption}
                maxLength={280}
                onChange={(e) => setCaption(e.target.value)}
              />
            </Field>
            <Button type="submit" variant="secondary" disabled={busy}>
              {tc('save')}
            </Button>
          </form>
        ) : null}
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <div className="flex flex-wrap items-center gap-2">
          {photo.mediaType === 'photo' ? (
            <HeartButton photo={photo} tripId={tripId} memberId={memberId} />
          ) : null}
          <DownloadOriginal photo={photo} />
          {photo.mediaType === 'photo' && !photo.hidden ? (
            <KeepOutOfBook photoId={photo.id} tripId={tripId} />
          ) : null}
          {organizer ? (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                void run('setPhotoHidden', { photoId: photo.id, hidden: !photo.hidden })
              }
            >
              {photo.hidden ? (
                <Eye aria-hidden className="size-4" />
              ) : (
                <EyeOff aria-hidden className="size-4" />
              )}
              {photo.hidden ? t('show') : t('hide')}
            </Button>
          ) : null}
          {mine || organizer ? (
            confirmDelete ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void run('deletePhoto', { photoId: photo.id }, true)}
              >
                <Trash2 aria-hidden className="size-4" />
                {t('confirmDelete')}
              </Button>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmDelete(true)}>
                <Trash2 aria-hidden className="size-4" />
                {tc('delete')}
              </Button>
            )
          ) : null}
        </div>
        {organizer && photo.hidden ? (
          <p className="text-sm text-text-muted">{t('hiddenHint')}</p>
        ) : null}
      </div>
    </Dialog>
  );
}

/**
 * Whoever is in a photo and would rather not be printed keeps it out of the
 * trip book, without saying why; organizers cannot put it back
 * (docs/plans/well-prepared.md, section 7).
 */
function KeepOutOfBook({ photoId, tripId }: { photoId: string; tripId: string }) {
  const t = useTranslations('photos');
  const { data: book } = useTripBook(tripId);
  const keep = useCloud<{ photoId: string; out: boolean }>('keepPhotoOut', [bookKey(tripId)]);
  if (!book) return null;
  const out = book.photosOut.some((p) => p.photoId === photoId && p.by === 'me');
  const Icon = out ? BookImage : BookX;
  return (
    <Button
      variant="secondary"
      disabled={keep.isPending}
      onClick={() => keep.mutate({ photoId, out: !out })}
    >
      <Icon aria-hidden className="size-4" />
      {t(out ? 'backInBook' : 'notInBook')}
    </Button>
  );
}

/** "1:05" for 65 seconds. */
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

/** A video on the wall: the playable copy, the poster while it loads. */
function VideoPlayer({ photo, label }: { photo: PhotoItem; label: string }) {
  const { data: play } = useFileUrls('Photo', photo.id, 'play');
  const { data: poster } = useFileUrls('Photo', photo.id, 'thumb');
  const source = play?.[0];
  if (!source) return <Skeleton className="aspect-video w-full rounded-control" />;
  return (
    <video
      controls
      playsInline
      preload="metadata"
      poster={poster?.[0]?.url}
      aria-label={label}
      className="max-h-[60dvh] w-full rounded-control bg-[#000000]"
    >
      <source src={source.url} type={source.contentType} />
    </video>
  );
}

const megabytes = (bytes: number) => Math.max(0.1, Math.round(bytes / 104_857.6) / 10);

/** The full-quality original, named after what it is, saved rather than shown. */
function DownloadOriginal({ photo }: { photo: PhotoItem }) {
  const t = useTranslations('photos');
  const { data } = useFileUrls('Photo', photo.id, 'original', true);
  const file = data?.[0];
  return (
    <Button asChild variant="secondary" disabled={!file}>
      <a href={file?.url} download aria-disabled={!file || undefined}>
        <Download aria-hidden className="size-4" />
        {file ? t('downloadOriginal', { size: megabytes(file.size) }) : t('download')}
      </a>
    </Button>
  );
}

/**
 * Every photo and video the member can see, as one ZIP of originals, made on
 * the server as it downloads (folders per day, captions.txt).
 */
function DownloadAll({ tripId }: { tripId: string }) {
  const t = useTranslations('photos');
  const tr = useTranslations();
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const { path } = await cloud<{ path: string }>('mediaArchiveLink', { tripId }, sessionToken);
      const url = new URL(path, new URL(publicEnv.parseServerUrl).origin);
      url.searchParams.set('lang', toLanguage(locale));
      window.location.assign(url.toString());
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={() => void start()} disabled={busy}>
        <Download aria-hidden className="size-4" />
        {t('downloadAll')}
      </Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
