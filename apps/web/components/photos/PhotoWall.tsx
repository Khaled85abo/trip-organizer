'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, ImagePlus, Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { pickText } from '@trip-organizer/shared';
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
import { cloud, errorKey } from '@/lib/parse/cloud';
import { photosKey, usePhotos, type PhotoItem } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline } from '@/lib/parse/timeline';

/**
 * The trip's photo wall (docs/04-features.md#photos-p3): everyone adds
 * photos, per activity or for the trip; organizers can hide one. Images are
 * re-encoded on upload, so location data never leaves the phone that took
 * them, and every image is served through a short-lived signed URL.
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
        {all.length ? upload : null}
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
          illustration={<ModuleArt kind="camera" />}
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
              <li key={photo.id} className="mb-3 break-inside-avoid">
                <button
                  type="button"
                  onClick={() => setOpenId(photo.id)}
                  aria-label={photo.caption ?? t('photoBy', { name })}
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
                  {photo.hidden ? (
                    <span className="glass absolute start-2 top-2 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold text-text">
                      <EyeOff aria-hidden className="size-3.5" />
                      {t('hidden')}
                    </span>
                  ) : null}
                  {photo.caption ? (
                    <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-[#000000a6] to-transparent px-3 pb-2 pt-6 text-start text-sm font-semibold text-[#FFFFFF]">
                      {photo.caption}
                    </span>
                  ) : null}
                </button>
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
          mine={open.uploaderId === timeline.me.memberId}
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
  mine,
  organizer,
  onClose,
}: {
  photo: PhotoItem;
  tripId: string;
  uploader: string;
  activity: string | null;
  mine: boolean;
  organizer: boolean;
  onClose: () => void;
}) {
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
      title={photo.caption ?? t('photoBy', { name: uploader })}
      description={[uploader, activity, format.relativeTime(new Date(photo.createdAt), now)]
        .filter(Boolean)
        .join(' · ')}
      closeLabel={tc('close')}
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <SecureImage
          objectClass="Photo"
          objectId={photo.id}
          variant="full"
          alt={photo.caption ?? t('photoBy', { name: uploader })}
          className="max-h-[60dvh] min-h-48 w-full rounded-control bg-surface-sunken"
          imgClassName="object-contain"
        />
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
        <div className="flex flex-wrap gap-2">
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
