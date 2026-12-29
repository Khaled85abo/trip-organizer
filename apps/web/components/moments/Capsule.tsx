'use client';

import { LockKeyhole, Trash2 } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  capsuleAudiences,
  capsulePhaseNow,
  MAX_CAPSULE_TEXT,
  type CapsuleAudience,
  type CapsuleNoteView,
  type SaveCapsuleNoteInput,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { capsuleKey, useCapsule } from '@/lib/parse/sharedMoments';
import { useTimeline } from '@/lib/parse/timeline';
import { CapsuleNotes, ThreePhotos } from './CapsuleNotes';

/**
 * The trip's time capsule (docs/plans/shared-moments.md, section 7): written
 * from the first evening until a week after the trip, sealed for a year, then
 * open to everyone who was there.
 */
export function CapsuleScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('capsule');
  const te = useTranslations();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { data: timeline } = useTimeline(tripId);
  const { data: capsule, isPending, isError } = useCapsule(tripId);
  const remove = useCloud<{ noteId: string }>('deleteCapsuleNote', [capsuleKey(tripId)]);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (isError || !capsule) return <EmptyState title={t('loadError')} />;

  const timeZone = timeline?.trip.timeZone;
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'long', timeZone });
  const opens = day(capsule.opensAt);
  // These end at midnight: the last day is the one before.
  const dayBefore = (iso: string) => day(new Date(Date.parse(iso) - 1).toISOString());
  const phase = capsulePhaseNow(capsule, now);
  const takeBack = (noteId: string, name: string | null) => {
    if (window.confirm(name ? t('removeConfirm', { name }) : t('takeBackConfirm')))
      remove.mutate({ noteId });
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero
        art="sparkles"
        title={phase === 'open' ? t('yearAgo') : t('title')}
        tagline={phase === 'open' ? t('openTagline') : t('tagline')}
      />
      {remove.error ? (
        <Notice tone="danger">{te(errorKey(remove.error) as 'errors.GENERIC')}</Notice>
      ) : null}
      {phase === 'early' ? (
        <Notice>
          {t('early', {
            when: format.dateTime(new Date(capsule.from), {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              hour: 'numeric',
              minute: '2-digit',
              timeZone,
            }),
          })}
        </Notice>
      ) : null}
      {phase === 'open' ? (
        <>
          <ThreePhotos tripId={tripId} />
          {capsule.group.length || capsule.mine.length ? (
            <CapsuleNotes
              capsule={capsule}
              canRemove={({ id }) =>
                Boolean(timeline?.me.isOrganizer) || capsule.mine.some((n) => n.id === id)
              }
              onRemove={takeBack}
            />
          ) : (
            <EmptyState title={t('nobody')} body={t('nobodyBody')} />
          )}
        </>
      ) : (
        <>
          <Notice>
            <span className="flex flex-col gap-1">
              <span>{t('sealedUntil', { date: opens })}</span>
              {phase === 'writing' ? (
                <span>
                  {now < new Date(capsule.sealedAt)
                    ? t('changeUntil', { date: dayBefore(capsule.sealedAt) })
                    : t('lastWeek', { date: dayBefore(capsule.until) })}
                </span>
              ) : null}
            </span>
          </Notice>
          {phase === 'early' ? null : (
            <div className="flex flex-col gap-4">
              {capsuleAudiences.map((audience) => {
                const note = capsule.mine.find((n) => n.audience === audience);
                if (phase === 'writing' && (!note || note.open))
                  return (
                    <Composer
                      key={`${audience}:${note?.id ?? 'new'}`}
                      tripId={tripId}
                      audience={audience}
                      note={note}
                      onTakeBack={takeBack}
                    />
                  );
                return note ? (
                  <Sealed
                    key={audience}
                    audience={audience}
                    busy={remove.isPending}
                    onTakeBack={() => takeBack(note.id, null)}
                  />
                ) : null;
              })}
              {phase === 'sealed' && !capsule.mine.length ? (
                <p className="text-center text-text-muted">{t('nothingFromYou')}</p>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Composer({
  tripId,
  audience,
  note,
  onTakeBack,
}: {
  tripId: string;
  audience: CapsuleAudience;
  note?: CapsuleNoteView;
  onTakeBack: (noteId: string, name: null) => void;
}) {
  const t = useTranslations('capsule');
  const te = useTranslations();
  const [text, setText] = useState(note?.text ?? '');
  const save = useCloud<SaveCapsuleNoteInput>('saveCapsuleNote', [capsuleKey(tripId)]);
  const changed = text.trim() !== (note?.text ?? '');
  return (
    <form
      className="card flex flex-col gap-3 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim() && changed) save.mutate({ tripId, audience, text: text.trim() });
      }}
    >
      <Field label={t(`to.${audience}`)} hint={t(`hint.${audience}`)}>
        <TextArea
          dir="auto"
          rows={4}
          maxLength={MAX_CAPSULE_TEXT}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      {save.error ? (
        <Notice tone="danger">{te(errorKey(save.error) as 'errors.GENERIC')}</Notice>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!text.trim() || !changed || save.isPending}>
          {note ? t('change') : t('putIn')}
        </Button>
        {note ? (
          <Button type="button" variant="ghost" onClick={() => onTakeBack(note.id, null)}>
            <Trash2 aria-hidden className="size-4" />
            {t('takeBack')}
          </Button>
        ) : null}
        <p role="status" className="text-sm font-semibold text-success">
          {note && !changed ? t('isIn') : ''}
        </p>
      </div>
    </form>
  );
}

function Sealed({
  audience,
  busy,
  onTakeBack,
}: {
  audience: CapsuleAudience;
  busy: boolean;
  onTakeBack: () => void;
}) {
  const t = useTranslations('capsule');
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      <LockKeyhole aria-hidden className="size-6 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-text">{t(`to.${audience}`)}</p>
        <p className="text-sm text-text-muted">{t('sealed')}</p>
      </div>
      <Button variant="ghost" disabled={busy} onClick={onTakeBack}>
        <Trash2 aria-hidden className="size-4" />
        {t('takeBack')}
      </Button>
    </div>
  );
}
