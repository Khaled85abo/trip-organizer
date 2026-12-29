'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Check, CloudOff, Flag, ListChecks, ScanQrCode, Undo2 } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  isGuideRole,
  pickText,
  utcToZonedDate,
  type RollCallPerson,
  type RollCallState,
  type RollCallView,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, Select } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { useDismissOutbox, useOutbox, useSendOrQueue } from '@/lib/offline/outbox';
import type { OutboxEntry } from '@/lib/offline/outboxRules';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { rollCallKey, useRollCall } from '@/lib/parse/prepared';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { isConnectionError, useConnection } from '@/lib/pwa/connection';
import { codeReader, memberOfCode } from '@/lib/tags/scan';
import { ScanDialog } from './ScanDialog';

const HOUR = 3_600_000;

/** One tick on a count: the later word about a member stands. */
export function withTick(
  state: RollCallState,
  tick: { memberId: string; here: boolean; at: string; by: string },
): RollCallState {
  const mark = (p: RollCallPerson) =>
    p.memberId === tick.memberId
      ? { ...p, at: tick.here ? tick.at : null, by: tick.here ? tick.by : null }
      : p;
  return {
    ...state,
    expected: state.expected.map(mark),
    notExpected: state.notExpected.map(mark),
  };
}

/** The ticks still waiting on this phone, on top of what the server knows. */
export function withWaiting(state: RollCallState, entries: OutboxEntry[], by: string) {
  return entries
    .filter(
      (e) =>
        e.write.fn === 'rollCallTick' &&
        e.status === 'pending' &&
        e.write.params.rollCallId === state.id,
    )
    .reduce(
      (s, e) =>
        withTick(s, {
          memberId: String(e.write.params.memberId),
          here: e.write.params.here === true,
          at: e.write.at,
          by,
        }),
      state,
    );
}

/**
 * Roll call (docs/plans/well-prepared.md, section 6): who is here and, first
 * and biggest, who is missing. Several helpers tick at once, by hand or with
 * the camera; ticks made without signal are sent once it is back.
 */
export function RollCall({ tripId }: { tripId: string }) {
  const t = useTranslations('rollCall');
  const te = useTranslations();
  const { data: timeline } = useTimeline(tripId);
  const guide = timeline ? isGuideRole(timeline.me.role) : false;
  const { data, error } = useRollCall(tripId, guide);
  // Our own code reader is fetched while there is signal, for the bus without any.
  useEffect(() => {
    if (guide) void codeReader().catch(() => undefined);
  }, [guide]);

  if (timeline && !guide) return <EmptyState title={t('guidesOnly')} />;
  if (error && !data) return <EmptyState title={te(errorKey(error) as 'errors.GENERIC')} />;
  if (!data || !timeline) return <Skeleton className="h-96 rounded-card" />;
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHero art="check" title={t('title')} tagline={t('tagline')} />
      {data.current ? (
        <Counting timeline={timeline} view={data} state={data.current} />
      ) : (
        <Start timeline={timeline} />
      )}
      {data.past.length ? <Past timeline={timeline} past={data.past} /> : null}
    </div>
  );
}

function Start({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('rollCall');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const { trip } = timeline;
  const today = utcToZonedDate(now, trip.timeZone);
  const steps = timeline.activities.filter(
    (a) => a.status !== 'cancelled' && utcToZonedDate(new Date(a.startAt), trip.timeZone) === today,
  );
  // The step that has begun, or begins within the hour.
  const near = steps.filter((a) => Date.parse(a.startAt) <= now.getTime() + HOUR).at(-1);
  const [picked, setPicked] = useState<string | null>(null);
  const activityId = picked ?? near?.id ?? '';
  const start = useCloud('startRollCall', [rollCallKey(trip.id)]);
  if (trip.status === 'archived') return <Notice>{t('archived')}</Notice>;
  return (
    <form
      className="card flex flex-col gap-4 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start.mutate({ tripId: trip.id, ...(activityId ? { activityId } : {}) });
      }}
    >
      <Field label={t('who')} hint={t('whoHint')}>
        <Select value={activityId} onChange={(e) => setPicked(e.target.value)}>
          <option value="">{t('everyone')}</option>
          {steps.map((a) => (
            <option key={a.id} value={a.id}>
              {a.allDay
                ? pickText(a.title, locale)
                : `${format.dateTime(new Date(a.startAt), { timeStyle: 'short', timeZone: trip.timeZone })} · ${pickText(a.title, locale)}`}
            </option>
          ))}
        </Select>
      </Field>
      {start.error ? (
        <Notice tone="danger">{te(errorKey(start.error) as 'errors.GENERIC')}</Notice>
      ) : null}
      <Button type="submit" size="lg" className="self-start" disabled={start.isPending}>
        <ListChecks aria-hidden className="size-5" />
        {t('start')}
      </Button>
    </form>
  );
}

function Counting({
  timeline,
  view,
  state: known,
}: {
  timeline: Timeline;
  view: RollCallView;
  state: RollCallState;
}) {
  const t = useTranslations('rollCall');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const tripId = timeline.trip.id;
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const dismiss = useDismissOutbox();
  const { online } = useConnection();
  const outbox = useOutbox(tripId);
  const [scanning, setScanning] = useState(false);
  const [ending, setEnding] = useState(false);
  const end = useCloud('endRollCall', [rollCallKey(tripId)]);
  const meName =
    timeline.roster.find((m) => m.id === timeline.me.memberId)?.displayName.split(' ')[0] ?? '';

  const state = withWaiting(known, outbox, meName);
  const waiting = outbox.filter((e) => e.write.fn === 'rollCallTick' && e.status === 'pending');
  const refused = outbox.filter(
    (e) => e.write.fn === 'rollCallTick' && e.status === 'error' && !isConnectionError(e.error),
  );
  const missing = state.expected.filter((p) => !p.at);
  const here = [...state.expected, ...state.notExpected]
    .filter((p) => p.at)
    .sort((a, b) => b.at!.localeCompare(a.at!));
  const away = state.notExpected.filter((p) => !p.at);
  const step = timeline.activities.find((a) => a.id === state.activityId);

  const tick = (memberId: string, isHere: boolean) => {
    const at = new Date().toISOString();
    const key = rollCallKey(tripId);
    // Shown at once; an answer already on its way must not undo it.
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<RollCallView>(key, (old) =>
      old?.current
        ? {
            ...old,
            current: withTick(old.current, { memberId, here: isHere, at, by: meName }),
          }
        : old,
    );
    const again = () => void queryClient.invalidateQueries({ queryKey: key });
    void sendOrQueue(
      'rollCallTick',
      { rollCallId: state.id, memberId, here: isHere, at },
      tripId,
    ).then((outcome) => (outcome === 'sent' ? again() : undefined), again);
  };
  const scanned = async (code: string) => {
    const memberId = await memberOfCode(code, view.codes);
    const person = [...state.expected, ...state.notExpected].find((p) => p.memberId === memberId);
    if (!person) return null;
    if (!person.at) tick(person.memberId, true);
    return person.name;
  };

  const all = state.expected.length;
  const count = all - missing.length;
  return (
    <>
      <section aria-labelledby="count" className="card flex flex-col gap-4 p-4 sm:p-5">
        <div>
          <p className="text-sm text-text-muted">
            {[
              step ? pickText(step.title, locale) : t('everyone'),
              t('startedBy', {
                name: state.startedBy,
                time: format.dateTime(new Date(state.startedAt), {
                  timeStyle: 'short',
                  timeZone: timeline.trip.timeZone,
                }),
              }),
            ].join(' · ')}
          </p>
          <h3 id="count" className="text-4xl font-extrabold tabular-nums text-text" role="status">
            {t('count', { here: count, all })}
          </h3>
        </div>
        <div aria-hidden className="h-3 overflow-hidden rounded-pill bg-surface-sunken">
          <div
            className="h-full rounded-pill bg-success transition-[width] duration-300"
            style={{ width: `${all ? (count / all) * 100 : 0}%` }}
          />
        </div>
        {!missing.length ? <Notice tone="success">{t('allHere')}</Notice> : null}
        {waiting.length || !online ? (
          <p className="flex items-center gap-2 text-sm text-text-muted">
            <CloudOff aria-hidden className="size-4 shrink-0" />
            {t('waiting', { count: waiting.length })}
          </p>
        ) : null}
        {refused.length ? (
          <Notice tone="danger">
            <span className="flex flex-wrap items-center gap-3">
              {te(errorKey(refused.at(-1)!.error) as 'errors.GENERIC')}
              <Button variant="secondary" onClick={() => refused.forEach((e) => dismiss(e.id))}>
                {te('common.close')}
              </Button>
            </span>
          </Notice>
        ) : null}
        {end.error ? (
          <Notice tone="danger">{te(errorKey(end.error) as 'errors.GENERIC')}</Notice>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {Object.keys(view.codes).length ? (
            <Button size="lg" onClick={() => setScanning(true)}>
              <ScanQrCode aria-hidden className="size-5" />
              {t('scan')}
            </Button>
          ) : null}
          <Button
            variant={ending ? 'primary' : 'secondary'}
            size="lg"
            disabled={end.isPending || !online}
            onClick={() =>
              missing.length && !ending
                ? setEnding(true)
                : end.mutate({ rollCallId: state.id }, { onSettled: () => setEnding(false) })
            }
          >
            <Flag aria-hidden className="size-5" />
            {ending ? t('endAnyway', { count: missing.length }) : t('end')}
          </Button>
        </div>
      </section>

      {missing.length ? (
        <section aria-labelledby="missing" className="flex flex-col gap-3">
          <SectionHeading id="missing" title={t('missing')} hint={t('missingHint')} />
          <ul className="grid gap-2 sm:grid-cols-2">
            {missing.map((p) => (
              <li key={p.memberId}>
                <button
                  type="button"
                  onClick={() => tick(p.memberId, true)}
                  aria-label={t('markHere', { name: p.name })}
                  className="card flex min-h-16 w-full items-center gap-3 px-4 text-start text-lg font-bold text-text transition-transform active:scale-[0.98]"
                >
                  <span
                    aria-hidden
                    className="size-7 shrink-0 rounded-full border-2 border-border-strong"
                  />
                  <bdi className="min-w-0 break-words">{p.name}</bdi>
                </button>
              </li>
            ))}
          </ul>
          <p className="px-1 text-sm text-text-muted">
            <Link href={`/trips/${tripId}/directory`} className="font-bold text-primary underline">
              {t('call')}
            </Link>
          </p>
        </section>
      ) : null}

      {here.length ? (
        <section aria-labelledby="here" className="flex flex-col gap-3">
          <SectionHeading id="here" title={t('here', { count: here.length })} />
          <ul className="card flex flex-col divide-y divide-border/60 px-4">
            {here.map((p) => (
              <li key={p.memberId} className="flex min-h-14 items-center gap-3 py-1">
                <Check aria-hidden className="size-5 shrink-0 text-success" strokeWidth={3} />
                <span className="min-w-0 flex-1">
                  <bdi className="font-semibold text-text">{p.name}</bdi>
                  <span className="block text-sm text-text-muted">
                    {[
                      format.dateTime(new Date(p.at!), {
                        timeStyle: 'short',
                        timeZone: timeline.trip.timeZone,
                      }),
                      p.by,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  onClick={() => tick(p.memberId, false)}
                  aria-label={t('undoFor', { name: p.name })}
                >
                  <Undo2 aria-hidden className="size-4" />
                  {t('undo')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {away.length ? (
        <section aria-labelledby="away" className="flex flex-col gap-3">
          <SectionHeading id="away" title={t('away')} hint={t('awayHint')} />
          <ul className="flex flex-wrap gap-2">
            {away.map((p) => (
              <li key={p.memberId}>
                <Button
                  variant="secondary"
                  onClick={() => tick(p.memberId, true)}
                  aria-label={t('markHere', { name: p.name })}
                >
                  <bdi>{p.name}</bdi>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {scanning ? (
        <ScanDialog onClose={() => setScanning(false)} onCode={scanned} left={missing.length} />
      ) : null}
    </>
  );
}

function Past({ timeline, past }: { timeline: Timeline; past: RollCallState[] }) {
  const t = useTranslations('rollCall');
  const locale = useLocale();
  const format = useFormatter();
  return (
    <section aria-labelledby="past" className="flex flex-col gap-3">
      <SectionHeading id="past" title={t('past')} hint={t('pastHint')} />
      <ul className="flex flex-col gap-2">
        {past.map((call) => {
          const step = timeline.activities.find((a) => a.id === call.activityId);
          const missing = call.expected.filter((p) => !p.at).map((p) => p.name);
          return (
            <li key={call.id} className="card flex flex-col px-4 py-3">
              <span className="text-sm text-text-muted">
                {format.dateTime(new Date(call.startedAt), {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                  timeZone: timeline.trip.timeZone,
                })}
                {step ? ` · ${pickText(step.title, locale)}` : null}
              </span>
              <span className="font-bold text-text">
                {t('count', {
                  here: call.expected.length - missing.length,
                  all: call.expected.length,
                })}
              </span>
              {missing.length ? (
                <span className="text-sm text-text">
                  {t('missingNames', { names: format.list(missing) })}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
