'use client';

import { Play, Square } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  syncMomentKinds,
  type StartSyncMomentInput,
  type SyncMomentKind,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { syncMomentKey, useSyncMoment } from '@/lib/parse/sharedMoments';
import { useTimeline } from '@/lib/parse/timeline';
import { syncArt, useSyncPhase } from './PhonesInSync';

/**
 * Where an organizer starts a moment on everyone's phones
 * (docs/plans/shared-moments.md, section 6). Nobody is notified, so the page
 * says to say it out loud.
 */
export function SyncManager({ tripId }: { tripId: string }) {
  const t = useTranslations('inSync');
  const te = useTranslations();
  const { data: timeline, isPending } = useTimeline(tripId);
  const { data: current } = useSyncMoment(tripId);
  const key = [syncMomentKey(tripId)];
  const start = useCloud<StartSyncMomentInput>('startSyncMoment', key);
  const stop = useCloud<{ tripId: string }>('stopSyncMoment', key);
  const [text, setText] = useState('');
  const moment = current?.moment ?? null;
  const phase = useSyncPhase(moment, current?.offset ?? 0);

  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!timeline) return <EmptyState title={te('errors.GENERIC')} />;
  if (!timeline.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  const archived = timeline.trip.status === 'archived';
  const running = moment !== null && phase?.phase !== 'over';
  const error = start.error ?? stop.error;
  const begin = (kind: SyncMomentKind) => {
    stop.reset();
    start.mutate({ tripId, kind, ...(text.trim() ? { text: text.trim() } : {}) });
  };

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero art="party" title={t('title')} tagline={t('tagline')} />
      <Notice>{t('sayIt')}</Notice>
      {error ? <Notice tone="danger">{te(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      {running ? (
        <div role="status" className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="font-bold text-text">
            {phase?.phase === 'ready'
              ? t('startsIn', { seconds: phase.secondsLeft })
              : t('running', { kind: t(`kinds.${moment.kind}.name`) })}
          </p>
          <Button
            variant="secondary"
            onClick={() => stop.mutate({ tripId })}
            disabled={stop.isPending}
          >
            <Square aria-hidden className="size-4" />
            {t('stop')}
          </Button>
        </div>
      ) : null}
      <Field label={t('words')} hint={t('wordsHint')}>
        <TextInput
          value={text}
          maxLength={80}
          dir="auto"
          onChange={(e) => setText(e.target.value)}
          disabled={archived}
        />
      </Field>
      <ul className="grid gap-3 sm:grid-cols-2">
        {syncMomentKinds.map((kind) => (
          <li key={kind} className="card flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <Bubble tone={artTone(syncArt[kind])} className="size-16 shrink-0">
                <ModuleArt kind={syncArt[kind]} />
              </Bubble>
              <h3 className="text-lg font-extrabold text-text">{t(`kinds.${kind}.name`)}</h3>
            </div>
            <p className="flex-1 text-sm text-text-muted">{t(`kinds.${kind}.body`)}</p>
            <Button
              onClick={() => begin(kind)}
              disabled={archived || running || start.isPending}
              aria-label={t('startKind', { kind: t(`kinds.${kind}.name`) })}
            >
              <Play aria-hidden className="size-4 rtl:-scale-x-100" />
              {t('start')}
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-text-muted">{t('gentle')}</p>
    </div>
  );
}
