'use client';

import { Check, Download, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { MAX_RECEIPTS_PER_MEMBER, toLanguage } from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { CurrencySelect } from '@/components/prepared/CurrencySelect';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt, RowCard } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { publicEnv } from '@/lib/env';
import { cloud, errorKey, useCloud } from '@/lib/parse/cloud';
import { receiptsKey, useReceipts, type ReceiptItem } from '@/lib/parse/company';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, useTimeline, type Timeline } from '@/lib/parse/timeline';
import { ReceiptRow, useMoney } from './parts';
import { ReceiptDialog } from './ReceiptDialog';
import { ReceiptForm } from './ReceiptForm';

/**
 * Receipts the organizers pay back (docs/plans/in-good-company.md, section 7).
 * A member sees their own; an organizer also what waits for an answer, what is
 * to be paid back, member by member, and what is done. No money moves here.
 */
export function Receipts({ tripId }: { tripId: string }) {
  const t = useTranslations('receipts');
  const { data: timeline } = useTimeline(tripId);
  const { data: receipts, isPending } = useReceipts(tripId);
  const [adding, setAdding] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ReceiptItem | null>(null);
  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!receipts) return <EmptyState title={t('loadError')} />;

  const { me, trip, roster } = timeline;
  const on = Boolean(trip.receipts);
  const writable = trip.status !== 'archived';
  const mine = receipts.filter((r) => r.memberId === me.memberId);
  const others = me.isOrganizer ? receipts.filter((r) => r.memberId !== me.memberId) : [];
  const nameOf = new Map(roster.map((m) => [m.id, m.displayName]));
  const open = receipts.find((r) => r.id === openId) ?? null;
  const canAdd = on && writable && mine.length < MAX_RECEIPTS_PER_MEMBER;
  const settled = receipts.some((r) => r.status === 'approved' || r.status === 'paid');

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHero
        art="ticket"
        title={t('title')}
        tagline={me.isOrganizer ? t('taglineOrganizer') : t('tagline')}
        actions={
          canAdd ? (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden className="size-4" />
              {t('add')}
            </Button>
          ) : undefined
        }
      />

      {on ? (
        trip.receipts?.note || (me.isOrganizer && writable) ? (
          <RowCard
            leading={<RowArt art="check" />}
            title={t('rules.title')}
            subtitle={trip.receipts?.note ? <bdi>{trip.receipts.note}</bdi> : t('rules.none')}
            trailing={
              me.isOrganizer && writable ? (
                <Button variant="ghost" onClick={() => setRulesOpen(true)}>
                  {t('change')}
                </Button>
              ) : undefined
            }
          />
        ) : null
      ) : receipts.length ? (
        <Notice>{t('offNow')}</Notice>
      ) : (
        <EmptyState
          illustration={<ModuleArt kind="ticket" live />}
          tone="sky"
          title={t('offTitle')}
          body={me.isOrganizer ? t('offOrganizer') : t('offMember')}
        >
          {me.isOrganizer && writable ? (
            <Button onClick={() => setRulesOpen(true)}>{t('turnOn')}</Button>
          ) : null}
        </EmptyState>
      )}

      {others.length ? (
        <Others receipts={others} timeline={timeline} nameOf={nameOf} onOpen={setOpenId} />
      ) : null}

      {mine.length ? (
        <section aria-labelledby="my-receipts" className="flex flex-col gap-3">
          {others.length ? <SectionHeading id="my-receipts" title={t('yours')} /> : null}
          <ul className="flex flex-col gap-2.5" aria-label={others.length ? undefined : t('yours')}>
            {mine.map((r) => (
              <li key={r.id}>
                <ReceiptRow receipt={r} onOpen={() => setOpenId(r.id)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {on && !receipts.length ? (
        <EmptyState
          illustration={<ModuleArt kind="ticket" live />}
          tone="sky"
          title={t('emptyTitle')}
          body={me.isOrganizer ? t('emptyOrganizer') : t('emptyMember')}
        />
      ) : null}

      {me.isOrganizer && settled ? <FinanceFile tripId={tripId} /> : null}
      {on || receipts.length ? (
        <p className="px-1 text-sm text-text-muted">
          {me.isOrganizer ? t('keptOrganizer') : t('kept')}
        </p>
      ) : null}

      {adding || editing ? (
        <ReceiptForm
          timeline={timeline}
          receipt={editing}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      ) : null}
      {open ? (
        <ReceiptDialog
          key={open.id}
          receipt={open}
          timeline={timeline}
          onEdit={() => {
            setOpenId(null);
            setEditing(open);
          }}
          onClose={() => setOpenId(null)}
        />
      ) : null}
      {rulesOpen ? <RulesDialog timeline={timeline} onClose={() => setRulesOpen(false)} /> : null}
    </div>
  );
}

/** What members sent: waiting for an answer, to be paid back, and done. */
function Others({
  receipts,
  timeline,
  nameOf,
  onOpen,
}: {
  receipts: ReceiptItem[];
  timeline: Timeline;
  nameOf: Map<string, string>;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('receipts');
  const tr = useTranslations();
  const money = useMoney();
  const pay = useCloud('decideReceipts', [receiptsKey(timeline.trip.id)]);
  // The oldest first: whoever waited longest is answered first.
  const waiting = receipts.filter((r) => r.status === 'sent').reverse();
  const approved = receipts.filter((r) => r.status === 'approved');
  const done = receipts.filter((r) => r.status === 'paid' || r.status === 'declined');
  const byMember = new Map<string, ReceiptItem[]>();
  for (const r of approved) byMember.set(r.memberId, [...(byMember.get(r.memberId) ?? []), r]);
  const rows = (items: ReceiptItem[], showStatus: boolean) => (
    <ul className="flex flex-col gap-2.5">
      {items.map((r) => (
        <li key={r.id}>
          <ReceiptRow
            receipt={r}
            by={nameOf.get(r.memberId)}
            showStatus={showStatus}
            onOpen={() => onOpen(r.id)}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      {waiting.length ? (
        <section aria-labelledby="receipts-waiting" className="flex flex-col gap-3">
          <SectionHeading id="receipts-waiting" title={t('waiting')} hint={money.sums(waiting)} />
          {rows(waiting, false)}
        </section>
      ) : null}
      {byMember.size ? (
        <section aria-labelledby="receipts-pay" className="flex flex-col gap-3">
          <SectionHeading id="receipts-pay" title={t('toPay')} hint={t('toPayHint')} />
          {pay.error ? (
            <Notice tone="danger">{tr(errorKey(pay.error) as 'errors.GENERIC')}</Notice>
          ) : null}
          {[...byMember].map(([memberId, items]) => {
            const name = nameOf.get(memberId) ?? '';
            return (
              <article key={memberId} className="card flex flex-col gap-1 p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold">
                      <bdi>{name}</bdi>
                    </h3>
                    <p className="text-xl font-extrabold tabular-nums">{money.sums(items)}</p>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={pay.isPending}
                    aria-label={t('paidBackTo', { name })}
                    onClick={() =>
                      pay.mutate({
                        tripId: timeline.trip.id,
                        receiptIds: items.slice(0, 100).map((r) => r.id),
                        decision: 'pay',
                      })
                    }
                  >
                    <Check aria-hidden className="size-4" />
                    {t('paidBack')}
                  </Button>
                </div>
                <ul className="divide-y divide-border/70">
                  {items.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(r.id)}
                        className="flex min-h-11 w-full items-baseline justify-between gap-3 rounded-control py-2 text-start text-sm hover:bg-text/6"
                      >
                        <span className="min-w-0 truncate font-semibold">
                          <bdi>{r.what}</bdi>
                        </span>
                        <span className="shrink-0 tabular-nums text-text-muted">
                          {money.one(r)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </section>
      ) : null}
      {done.length ? (
        <details className="group flex flex-col">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-control px-1 font-bold text-primary">
            {t('done', { count: done.length })}
          </summary>
          <div className="pt-2">{rows(done, true)}</div>
        </details>
      ) : null}
    </>
  );
}

/** One file for finance, made when it is asked for. */
function FinanceFile({ tripId }: { tripId: string }) {
  const t = useTranslations('receipts');
  const tr = useTranslations();
  const locale = useLocale();
  const { sessionToken } = useParseSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const { path } = await cloud<{ path: string }>('receiptsFileLink', { tripId }, sessionToken);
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
    <section aria-labelledby="receipts-file" className="flex flex-col gap-3">
      <SectionHeading id="receipts-file" title={t('finance')} hint={t('financeHint')} />
      <div>
        <Button variant="secondary" disabled={busy} onClick={() => void start()}>
          <Download aria-hidden className="size-4" />
          {t('financeDownload')}
        </Button>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </section>
  );
}

/** Turns receipts on, and says what is paid back. */
function RulesDialog({ timeline, onClose }: { timeline: Timeline; onClose: () => void }) {
  const t = useTranslations('receipts');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const { trip } = timeline;
  const save = useCloud('saveReceiptRules', [timelineKey(trip.id)]);
  const [currency, setCurrency] = useState(trip.receipts?.currency ?? trip.settings.currency);
  const [note, setNote] = useState(trip.receipts?.note ?? '');
  const send = (rules: { currency: string; note?: string } | null) =>
    save.mutate({ tripId: trip.id, rules }, { onSuccess: onClose });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('rules.title')}
      description={t('rules.body')}
      closeLabel={tc('close')}
      footer={
        <>
          {trip.receipts ? (
            <Button
              variant="ghost"
              className="me-auto"
              disabled={save.isPending}
              onClick={() => send(null)}
            >
              {t('rules.turnOff')}
            </Button>
          ) : null}
          <Button
            disabled={save.isPending}
            onClick={() => send({ currency, ...(note.trim() ? { note: note.trim() } : {}) })}
          >
            {trip.receipts ? tc('save') : t('turnOn')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('rules.note')} optional optionalLabel={tc('optional')}>
          <TextInput
            dir="auto"
            maxLength={200}
            value={note}
            placeholder={t('rules.notePlaceholder')}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Field label={t('rules.currency')} hint={t('rules.currencyHint')}>
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}

/** On the dashboard: how many receipts wait for an organizer's answer. Nothing when none does. */
export function ReceiptsWaiting({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('receipts');
  const money = useMoney();
  const { data } = useReceipts(timeline.trip.id);
  const waiting = (data ?? []).filter(
    (r) => r.status === 'sent' && r.memberId !== timeline.me.memberId,
  );
  if (!waiting.length) return null;
  return (
    <RowCard
      href={`/trips/${timeline.trip.id}/receipts`}
      leading={<RowArt art="ticket" />}
      title={t('waitingCount', { count: waiting.length })}
      subtitle={money.sums(waiting)}
    />
  );
}

/** On the documents page, where somebody with a receipt in their hand may look first. */
export function ReceiptsLink({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('receipts');
  if (!timeline.trip.receipts) return null;
  return (
    <RowCard
      href={`/trips/${timeline.trip.id}/receipts`}
      leading={<RowArt art="ticket" />}
      title={t('title')}
      subtitle={timeline.me.isOrganizer ? t('taglineOrganizer') : t('tagline')}
    />
  );
}
