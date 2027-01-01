'use client';

import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Heart, Link2, Pencil, Plus, X } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { MAX_SONGS_PER_MEMBER, musicServices, playlistOf } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { cloud, errorKey, useCloud } from '@/lib/parse/cloud';
import { songsKey, useSongs, type SongItem } from '@/lib/parse/company';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, useTimeline, type Timeline } from '@/lib/parse/timeline';

/**
 * The trip's soundtrack (docs/plans/in-good-company.md, section 4): songs
 * from everyone, the most loved first, and the organizers' link to a shared
 * playlist. Nothing here is loaded from a music service.
 */
export function Soundtrack({ tripId }: { tripId: string }) {
  const t = useTranslations('soundtrack');
  const { data: timeline } = useTimeline(tripId);
  const { data: songs, isPending } = useSongs(tripId);
  const [adding, setAdding] = useState(false);
  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!songs) return <EmptyState title={t('loadError')} />;

  const { me } = timeline;
  const writable = timeline.trip.status !== 'archived';
  const mine = songs.filter((s) => s.memberId === me.memberId).length;
  const canAdd = writable && mine < MAX_SONGS_PER_MEMBER;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero
        art="concert"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          canAdd ? (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden className="size-4" />
              {t('add')}
            </Button>
          ) : undefined
        }
      />
      <PlaylistCard timeline={timeline} writable={writable} />
      {songs.length ? (
        <section aria-labelledby="songs" className="flex flex-col gap-3">
          <SectionHeading
            id="songs"
            title={t('songs')}
            hint={writable ? t('songsHint', { max: MAX_SONGS_PER_MEMBER }) : undefined}
          />
          <Songs songs={songs} timeline={timeline} writable={writable} />
        </section>
      ) : (
        <EmptyState
          illustration={<ModuleArt kind="concert" live />}
          tone="violet"
          title={t('empty')}
          body={canAdd ? t('emptyHint') : undefined}
        />
      )}
      {adding ? <AddSong tripId={tripId} onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

/**
 * The songs as they stood when the page was opened, new ones on top: a heart
 * does not move its song away under the finger.
 */
function Songs({
  songs,
  timeline,
  writable,
}: {
  songs: SongItem[];
  timeline: Timeline;
  writable: boolean;
}) {
  const [opened] = useState(() => songs.map((s) => s.id));
  const { me, roster, trip } = timeline;
  const nameOf = new Map(roster.map((m) => [m.id, m.displayName]));
  return (
    <ol className="card divide-y divide-border/70 px-4 py-1 sm:px-5">
      {[...songs]
        .sort((a, b) => opened.indexOf(a.id) - opened.indexOf(b.id))
        .map((song) => (
          <SongRow
            key={song.id}
            song={song}
            tripId={trip.id}
            by={nameOf.get(song.memberId)}
            memberId={me.memberId}
            writable={writable}
            removable={writable && (me.isOrganizer || song.memberId === me.memberId)}
          />
        ))}
    </ol>
  );
}

/** One song: what it is, who wants it and why, and a heart that says *me too*. */
function SongRow({
  song,
  tripId,
  by,
  memberId,
  writable,
  removable,
}: {
  song: SongItem;
  tripId: string;
  by: string | undefined;
  memberId: string;
  writable: boolean;
  removable: boolean;
}) {
  const t = useTranslations('soundtrack');
  const { sessionToken } = useParseSession();
  const queryClient = useQueryClient();
  const remove = useCloud('removeSong', [songsKey(tripId)]);
  const loved = song.hearts.includes(memberId);
  const count = song.hearts.length;
  const heart = async () => {
    const key = songsKey(tripId);
    await queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<SongItem[]>(key, (all) =>
      all?.map((s) =>
        s.id === song.id
          ? {
              ...s,
              hearts: loved ? s.hearts.filter((id) => id !== memberId) : [...s.hearts, memberId],
            }
          : s,
      ),
    );
    await cloud('heartSong', { songId: song.id, on: !loved }, sessionToken).catch(() =>
      queryClient.invalidateQueries({ queryKey: key }),
    );
  };
  return (
    <li className="flex items-center gap-2 py-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-bold leading-snug text-text">
          <bdi>{song.title}</bdi>
        </p>
        {song.artist ? (
          <p className="text-sm font-semibold text-text">
            <bdi>{song.artist}</bdi>
          </p>
        ) : null}
        {song.note ? (
          <p className="text-sm text-text-muted">
            <bdi>{song.note}</bdi>
          </p>
        ) : null}
        {by ? (
          <p className="text-xs text-text-muted">
            <bdi>{by}</bdi>
          </p>
        ) : null}
      </div>
      <button
        type="button"
        aria-pressed={loved}
        aria-label={t('heart', { title: song.title, count })}
        disabled={!writable}
        onClick={() => void heart()}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-pill px-3 text-sm font-bold tabular-nums text-text transition-transform enabled:hover:bg-text/8 enabled:active:scale-90"
      >
        <Heart
          aria-hidden
          className={cx('size-5', loved ? 'fill-[#e11d48] text-[#e11d48]' : 'text-text-muted')}
        />
        <span aria-hidden>{count || null}</span>
      </button>
      {removable ? (
        <IconButton
          label={t('remove', { title: song.title })}
          icon={<X className="size-4" />}
          disabled={remove.isPending}
          onClick={() =>
            window.confirm(t('confirmRemove', { title: song.title })) &&
            remove.mutate({ songId: song.id })
          }
        />
      ) : null}
    </li>
  );
}

function AddSong({ tripId, onClose }: { tripId: string; onClose: () => void }) {
  const t = useTranslations('soundtrack');
  const tr = useTranslations();
  const save = useCloud('addSong', [songsKey(tripId)]);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [note, setNote] = useState('');
  const add = () =>
    save.mutate(
      {
        tripId,
        title: title.trim(),
        ...(artist.trim() ? { artist: artist.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      },
      { onSuccess: onClose },
    );
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('addTitle')}
      closeLabel={tr('common.close')}
      footer={
        <Button disabled={!title.trim() || save.isPending} onClick={add}>
          {save.isPending ? tr('common.saving') : t('addDo')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('song')}>
          <TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label={t('artist')} optional optionalLabel={tr('common.optional')}>
          <TextInput value={artist} maxLength={120} onChange={(e) => setArtist(e.target.value)} />
        </Field>
        <Field label={t('why')} optional optionalLabel={tr('common.optional')}>
          <TextInput
            value={note}
            maxLength={200}
            placeholder={t('whyPlaceholder')}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}

/** The organizers' link to a shared playlist: it opens where the music is, when it is tapped. */
function PlaylistCard({ timeline, writable }: { timeline: Timeline; writable: boolean }) {
  const t = useTranslations('soundtrack');
  const [editing, setEditing] = useState(false);
  const playlist = timeline.trip.playlist ? playlistOf(timeline.trip.playlist) : null;
  const canEdit = writable && timeline.me.isOrganizer;
  if (!playlist && !canEdit) return null;
  return (
    <>
      {playlist ? (
        <div className="card flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:p-5">
          <div className="min-w-0 flex-1 basis-52">
            <h3 className="font-bold text-text">{t('playlist')}</h3>
            <p className="text-sm text-text-muted">{t('playlistHint')}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="secondary">
              <a href={playlist.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden className="size-4 rtl:-scale-x-100" />
                {t('openIn', { service: playlist.service })}
              </a>
            </Button>
            {canEdit ? (
              <IconButton
                label={t('editPlaylist')}
                icon={<Pencil className="size-4" />}
                onClick={() => setEditing(true)}
              />
            ) : null}
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="self-start" onClick={() => setEditing(true)}>
          <Link2 aria-hidden className="size-4" />
          {t('addPlaylist')}
        </Button>
      )}
      {editing ? <PlaylistForm timeline={timeline} onClose={() => setEditing(false)} /> : null}
    </>
  );
}

function PlaylistForm({ timeline, onClose }: { timeline: Timeline; onClose: () => void }) {
  const t = useTranslations('soundtrack');
  const tr = useTranslations();
  const format = useFormatter();
  const tripId = timeline.trip.id;
  const save = useCloud('savePlaylist', [timelineKey(tripId)]);
  const [url, setUrl] = useState(timeline.trip.playlist ?? '');
  const known = playlistOf(url);
  const typed = Boolean(url.trim());
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('playlist')}
      description={t('playlistBody')}
      closeLabel={tr('common.close')}
      footer={
        <Button
          disabled={(typed && !known) || save.isPending}
          onClick={() =>
            save.mutate({ tripId, url: known ? known.url : null }, { onSuccess: onClose })
          }
        >
          {save.isPending ? tr('common.saving') : tr('common.save')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('link')} hint={t('linkHint')}>
          <TextInput
            type="url"
            dir="ltr"
            inputMode="url"
            value={url}
            maxLength={500}
            placeholder="https://"
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <p role="status" className="text-sm font-semibold text-text empty:hidden">
          {known ? t('known', { service: known.service }) : null}
          {typed && !known ? t('unknown', { services: format.list(musicServices) }) : null}
        </p>
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}

/** On a journey's page: where the music is. Nothing where there is none and none can be added. */
export function SoundtrackRow({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('soundtrack');
  const { data: songs } = useSongs(timeline.trip.id);
  if (!songs || (!songs.length && !timeline.trip.playlist && timeline.trip.status === 'archived'))
    return null;
  return (
    <RowCard
      href={`/trips/${timeline.trip.id}/soundtrack`}
      leading={<RowArt art="concert" />}
      title={t('title')}
      subtitle={songs.length ? t('count', { count: songs.length }) : t('rowEmpty')}
    />
  );
}
