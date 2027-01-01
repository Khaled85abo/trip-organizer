'use client';

import { Check, Undo2 } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { legToAsk, moduleArtKindOf, type HomeLeg, type HomeReport } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { OutboxNote } from '@/components/pwa/OutboxNote';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useOutbox } from '@/lib/offline/outbox';
import { outboxStateFor } from '@/lib/offline/outboxRules';
import { useHome, useReportLeg } from '@/lib/parse/atHome';
import { errorKey } from '@/lib/parse/cloud';
import type { Timeline } from '@/lib/parse/timeline';
import { useIsPreviewing } from '@/lib/preview/preview';
import { isConnectionError } from '@/lib/pwa/connection';
import { flies, useLegName } from './legWords';

/** As long as the emails wait, so that a slip of the thumb reaches nobody (docs/plans/people-at-home.md). */
const UNDO_MS = 60_000;

/**
 * *Landed? Tell Mum and Dad.* On My Trip, only for a member somebody follows,
 * from two hours before a journey until they have said that they arrived. One
 * tap, also without signal. No notification ever reminds of it.
 */
export function HomeCard({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('atHome');
  const tr = useTranslations();
  const format = useFormatter();
  const tripId = timeline.trip.id;
  const previewing = useIsPreviewing();
  const now = useNow({ updateInterval: 30_000 });
  const { data: home } = useHome(tripId, timeline.trip.settings.atHome && !previewing);
  const report = useReportLeg(tripId);
  const outbox = useOutbox(tripId).filter((e) => e.write.fn === 'reportHomeLeg');
  const nameOf = useLegName();
  const [said, setSaid] = useState<{ leg: HomeLeg; what: HomeReport; at: number } | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (!home?.on || !home.links.length || previewing) return null;

  const fresh = said && +now - said.at < UNDO_MS ? said : null;
  const legs = home.legs.filter((l) => l.shown && !l.blocked);
  // The latest journey that asks: after a change of planes, the one just flown.
  const asking = legs.findLast((l) => legToAsk(l, now));
  const leg = fresh?.leg ?? asking;
  if (!leg) return null;
  const what = fresh?.what ?? legToAsk(leg, now)!;

  // Without signal nobody at home can see it yet: the note under the buttons says when they will.
  const { waiting } = outboxStateFor(outbox, leg.id, isConnectionError);

  const say = async (on: boolean) => {
    setError(null);
    setSaid(on ? { leg, what, at: Date.now() } : null);
    try {
      await report(leg.id, what, on);
    } catch (err) {
      setSaid(null);
      setError(err);
    }
  };
  const words = what === 'onboard' ? 'onboard' : flies(leg) ? 'landed' : 'arrived';
  const art = moduleArtKindOf('transport', { mode: leg.mode });
  const { what: by, where } = nameOf(leg);
  return (
    <section
      aria-labelledby="home-card"
      className="card bg-surface-raised/92 flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex items-center gap-4">
        <Bubble tone={artTone(art)} className="size-16 shrink-0">
          <ModuleArt kind={art} live />
        </Bubble>
        <div className="min-w-0 flex-1">
          <h2
            id="home-card"
            role="status"
            className="text-lg font-extrabold leading-tight text-text"
          >
            {fresh ? t(waiting ? 'noted' : 'said') : t(`ask.${words}`)}
          </h2>
          {fresh ? null : (
            <p className="text-sm text-text-muted">
              {home.links.length > 2
                ? t('tellAll')
                : t('tell', { names: format.list(home.links.map((l) => l.name)) })}
            </p>
          )}
          <p className="text-xs text-text-muted">{[by, where].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {fresh ? (
          <Button variant="ghost" onClick={() => void say(false)}>
            <Undo2 aria-hidden className="size-4 rtl:-scale-x-100" />
            {t('undo')}
          </Button>
        ) : (
          <Button onClick={() => void say(true)}>
            <Check aria-hidden className="size-4" />
            {t(`do.${words}`)}
          </Button>
        )}
        <OutboxNote tripId={tripId} target={leg.id} fn="reportHomeLeg" />
      </div>
      {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
    </section>
  );
}
