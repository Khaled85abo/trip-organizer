'use client';

import { ArrowLeft, Check, Copy, Mail, Plus, Send, Trash2, UserPlus, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  destinationLanguage,
  MAX_VENUES,
  pickText,
  type AskVenuesInput,
  type VenueAskRow,
  type VenueRequestRow,
} from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { RowMenu } from '@/components/ui/RowMenu';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { errorDetail, errorKey, useCloud } from '@/lib/parse/cloud';
import { useVenueRequests, venuesKey } from '@/lib/parse/prepared';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { formatMoney } from '@/lib/prepared/money';
import { AskVenuesDialog, readyVenues, VenueRows, type VenueDraft } from './AskVenuesDialog';

/**
 * One question to several venues, and their answers side by side
 * (docs/plans/well-prepared.md, section 4). Nothing is booked here.
 */
export function Venues({ tripId }: { tripId: string }) {
  const t = useTranslations('venues');
  const te = useTranslations();
  const { data: timeline } = useTimeline(tripId);
  const { data, error } = useVenueRequests(tripId, Boolean(timeline?.me.isOrganizer));
  const [asking, setAsking] = useState(false);
  const ask = useCloud<AskVenuesInput & Record<string, unknown>>('askVenues', [venuesKey(tripId)]);
  if (timeline && !timeline.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  if (error && !data) return <EmptyState title={te(errorKey(error) as 'errors.GENERIC')} />;
  if (!data || !timeline) return <Skeleton className="h-96 rounded-card" />;
  const writable = timeline.trip.status !== 'archived';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <Link
        href={`/trips/${tripId}/partners`}
        className="inline-flex min-h-11 items-center gap-2 self-start text-sm text-text-muted"
      >
        <ArrowLeft aria-hidden className="size-4 rtl:-scale-x-100" />
        {t('back')}
      </Link>
      <PageHero
        art="cloche"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          writable ? (
            <Button size="lg" onClick={() => setAsking(true)}>
              <Send aria-hidden className="size-5 rtl:-scale-x-100" />
              {t('ask')}
            </Button>
          ) : null
        }
      />
      {data.length === 0 ? (
        <EmptyState
          illustration={<ModuleArt kind="cloche" live />}
          title={t('empty')}
          body={t('emptyBody')}
        />
      ) : (
        <ul className="flex flex-col gap-6">
          {data.map((row) => (
            <li key={row.id}>
              <Request row={row} timeline={timeline} writable={writable} />
            </li>
          ))}
        </ul>
      )}
      {asking ? (
        <AskVenuesDialog
          timeline={timeline}
          pending={ask.isPending}
          error={
            ask.error
              ? (errorDetail(ask.error) ?? te(errorKey(ask.error) as 'errors.GENERIC'))
              : null
          }
          onClose={() => {
            ask.reset();
            setAsking(false);
          }}
          onAsk={(input) => ask.mutate(input, { onSuccess: () => setAsking(false) })}
        />
      ) : null}
    </div>
  );
}

type Open =
  | { kind: 'choose'; ask: VenueAskRow }
  | { kind: 'link'; url: string; name: string }
  | { kind: 'add' }
  | { kind: 'close' }
  | null;

function Request({
  row,
  timeline,
  writable,
}: {
  row: VenueRequestRow;
  timeline: Timeline;
  writable: boolean;
}) {
  const t = useTranslations('venues');
  const tc = useTranslations('common');
  const te = useTranslations();
  const locale = useLocale();
  const format = useFormatter();
  const tripId = timeline.trip.id;
  const keys = [venuesKey(tripId)];
  const choose = useCloud<{ askId: string }>('chooseVenue', [...keys, ['trip', tripId]]);
  const link = useCloud<{ askId: string; sendEmail: boolean }, { url: string; emailed: boolean }>(
    'venueLink',
    keys,
  );
  const add = useCloud<{ requestId: string; venues: AskVenuesInput['venues'] }>('addVenues', keys);
  const close = useCloud<{ requestId: string }>('closeVenueRequest', keys);
  const remove = useCloud<{ requestId: string }>('deleteVenueRequest', keys);
  const [open, setOpen] = useState<Open>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const over = Date.parse(row.closesAt) < now;
  const live = row.state === 'open' && !over;
  const step = timeline.activities.find((a) => a.id === row.activityId);
  const failed = choose.error ?? link.error ?? add.error ?? close.error ?? remove.error;
  // Yes with a price first, cheapest first; then yes, those still to answer, and no.
  const rank = (a: VenueAskRow) => (!a.answer ? 2 : !a.answer.can ? 3 : a.answer.price ? 0 : 1);
  const asks = [...row.asks].sort(
    (a, b) =>
      Number(b.id === row.chosenAskId) - Number(a.id === row.chosenAskId) ||
      rank(a) - rank(b) ||
      (a.answer?.price?.currency === b.answer?.price?.currency
        ? (a.answer?.price?.amount ?? 0) - (b.answer?.price?.amount ?? 0)
        : 0),
  );

  return (
    <section aria-label={row.title} className="card flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-extrabold leading-snug text-text">
            <bdi>{row.title}</bdi>
          </h3>
          <p className="text-text-muted">
            {[
              format.dateTime(new Date(row.startAt), {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: 'numeric',
                minute: '2-digit',
                timeZone: timeline.trip.timeZone,
              }),
              t('peopleCount', { count: row.people }),
              row.budget
                ? t('atMost', {
                    amount: formatMoney(row.budget.amount, row.budget.currency, locale),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {step ? (
            <p className="text-sm text-text-muted">
              {t('forStep', { step: pickText(step.title, locale) })}
            </p>
          ) : null}
        </div>
        {live ? null : <Badge>{t(row.state === 'chosen' ? 'decided' : 'over')}</Badge>}
        {writable ? (
          <RowMenu
            label={t('menuFor', { title: row.title })}
            items={[
              live &&
                row.asks.length < MAX_VENUES && {
                  key: 'add',
                  label: t('addVenue'),
                  icon: <Plus className="size-4" />,
                  onSelect: () => setOpen({ kind: 'add' }),
                },
              live && {
                key: 'close',
                label: t('close'),
                icon: <X className="size-4" />,
                onSelect: () => setOpen({ kind: 'close' }),
              },
              !live && {
                key: 'delete',
                label: tc('delete'),
                icon: <Trash2 className="size-4" />,
                tone: 'danger' as const,
                onSelect: () => remove.mutate({ requestId: row.id }),
              },
            ]}
          />
        ) : null}
      </div>
      {row.wishes ? (
        <p dir="auto" className="whitespace-pre-line text-text">
          {row.wishes}
        </p>
      ) : null}
      {failed ? (
        <Notice tone="danger">
          {errorDetail(failed) ?? te(errorKey(failed) as 'errors.GENERIC')}
        </Notice>
      ) : null}
      {sentTo ? <Notice tone="success">{t('sentAgain', { name: sentTo })}</Notice> : null}

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {asks.map((ask) => (
          <li key={ask.id}>
            <Answer
              ask={ask}
              row={row}
              live={live && writable}
              onChoose={() => setOpen({ kind: 'choose', ask })}
              onSend={() =>
                link.mutate(
                  { askId: ask.id, sendEmail: true },
                  { onSuccess: (res) => setSentTo(res.emailed ? ask.name : null) },
                )
              }
              onLink={() =>
                link.mutate(
                  { askId: ask.id, sendEmail: false },
                  {
                    onSuccess: (res) => setOpen({ kind: 'link', url: res.url, name: ask.name }),
                  },
                )
              }
            />
          </li>
        ))}
      </ul>
      {row.state === 'chosen' ? (
        <Notice
          action={
            <Link
              href={`/trips/${tripId}/partners`}
              className="font-bold text-primary underline-offset-2 hover:underline"
            >
              {t('toPartners')}
            </Link>
          }
        >
          {t('chosenNext')}
        </Notice>
      ) : null}

      <Dialog
        open={open?.kind === 'choose' || open?.kind === 'close'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={
          open?.kind === 'choose' ? t('chooseTitle', { name: open.ask.name }) : t('closeTitle')
        }
        description={open?.kind === 'choose' ? t('chooseBody') : t('closeBody')}
        closeLabel={tc('close')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(null)}>
              {tc('cancel')}
            </Button>
            <Button
              disabled={choose.isPending || close.isPending}
              onClick={() => {
                if (open?.kind === 'choose')
                  choose.mutate({ askId: open.ask.id }, { onSettled: () => setOpen(null) });
                else close.mutate({ requestId: row.id }, { onSettled: () => setOpen(null) });
              }}
            >
              {t(open?.kind === 'choose' ? 'choose' : 'close')}
            </Button>
          </>
        }
      >
        {open?.kind === 'choose' ? (
          <ul className="flex list-disc flex-col gap-2 ps-5 text-text">
            <li>{t('chooseEmail')}</li>
            <li>{t('choosePartner')}</li>
            {open.ask.answer?.courses.length && step?.type === 'meal' ? (
              <li>{t('chooseMenu', { step: pickText(step.title, locale) })}</li>
            ) : null}
            <li>{t('chooseOthers')}</li>
          </ul>
        ) : null}
      </Dialog>
      <Dialog
        open={open?.kind === 'link'}
        onOpenChange={(o) => !o && setOpen(null)}
        title={t('linkTitle', { name: open?.kind === 'link' ? open.name : '' })}
        description={t('linkBody')}
        closeLabel={tc('close')}
      >
        {open?.kind === 'link' ? <LinkRow url={open.url} /> : null}
      </Dialog>
      {open?.kind === 'add' ? (
        <AddVenues
          max={MAX_VENUES - row.asks.length}
          timeZone={timeline.trip.timeZone}
          pending={add.isPending}
          onClose={() => setOpen(null)}
          onAdd={(venues) =>
            add.mutate({ requestId: row.id, venues }, { onSettled: () => setOpen(null) })
          }
        />
      ) : null}
    </section>
  );
}

function LinkRow({ url }: { url: string }) {
  const tc = useTranslations('common');
  const t = useTranslations('venues');
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <TextInput
        readOnly
        dir="ltr"
        value={url}
        aria-label={t('link')}
        onFocus={(e) => e.target.select()}
      />
      <Button
        variant="secondary"
        onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
      >
        <Copy aria-hidden className="size-4" />
        {tc(copied ? 'copied' : 'copy')}
      </Button>
    </div>
  );
}

function AddVenues({
  max,
  timeZone,
  pending,
  onClose,
  onAdd,
}: {
  max: number;
  timeZone: string;
  pending: boolean;
  onClose: () => void;
  onAdd: (venues: AskVenuesInput['venues']) => void;
}) {
  const t = useTranslations('venues');
  const tc = useTranslations('common');
  const language = destinationLanguage(timeZone);
  const [rows, setRows] = useState<VenueDraft[]>([
    { key: 1, name: '', email: '', locale: language },
  ]);
  const venues = readyVenues(rows);
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      size="xl"
      title={t('addVenue')}
      description={t('addBody')}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button disabled={!venues || pending} onClick={() => onAdd(venues!)}>
            <Send aria-hidden className="size-4 rtl:-scale-x-100" />
            {pending
              ? t('sending')
              : venues
                ? t('sendTo', { count: venues.length })
                : t('sendToNone')}
          </Button>
        </>
      }
    >
      <VenueRows rows={rows} onChange={setRows} max={max} language={language} />
    </Dialog>
  );
}

/** One venue's answer: the same things in the same place, so that eyes can compare. */
function Answer({
  ask,
  row,
  live,
  onChoose,
  onSend,
  onLink,
}: {
  ask: VenueAskRow;
  row: VenueRequestRow;
  live: boolean;
  onChoose: () => void;
  onSend: () => void;
  onLink: () => void;
}) {
  const t = useTranslations('venues');
  const ta = useTranslations('allergens.codes');
  const td = useTranslations('diets');
  const locale = useLocale();
  const format = useFormatter();
  const chosen = ask.id === row.chosenAskId;
  const { answer } = ask;
  const day = (iso: string) => format.dateTime(new Date(iso), { day: 'numeric', month: 'short' });
  const status = answer
    ? t(answer.can ? 'can' : 'cannot')
    : !ask.emailed
      ? t('notSent')
      : ask.openedAt
        ? t('opened', { date: day(ask.openedAt) })
        : t('waiting');
  return (
    <div
      className={cx(
        'flex h-full flex-col gap-3 rounded-control bg-surface-raised/80 p-3.5 ring-1 ring-inset ring-border/70',
        chosen && 'ring-2 ring-primary',
        !chosen && (row.state === 'chosen' || answer?.can === false) && 'opacity-75',
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="font-extrabold leading-snug text-text">
            <bdi>{ask.name}</bdi>
          </h4>
          <p
            className={cx(
              'text-sm',
              answer?.can ? 'font-semibold text-primary' : 'text-text-muted',
            )}
          >
            {status}
          </p>
        </div>
        {chosen ? (
          <Badge tone="primary">
            <Check aria-hidden className="size-3" />
            {t('chosen')}
          </Badge>
        ) : null}
        {live ? (
          <RowMenu
            label={t('menuFor', { title: ask.name })}
            items={[
              {
                key: 'send',
                label: t('sendAgain'),
                icon: <Mail className="size-4" />,
                onSelect: onSend,
              },
              {
                key: 'link',
                label: t('newLink'),
                icon: <Copy className="size-4" />,
                onSelect: onLink,
              },
            ]}
          />
        ) : null}
      </div>
      {answer?.price ? (
        <p>
          <span className="text-2xl font-extrabold tabular-nums text-text">
            {formatMoney(answer.price.amount, answer.price.currency, locale)}
          </span>{' '}
          <span className="text-sm text-text-muted">
            {t('each', {
              total: formatMoney(answer.price.amount * row.people, answer.price.currency, locale),
            })}
          </span>
        </p>
      ) : null}
      {ask.suits !== null && row.withNeedsCount ? (
        <p className="text-sm text-text">
          {t('suits', { n: ask.suits, count: row.withNeedsCount })}
        </p>
      ) : null}
      {answer?.until ? (
        <p className="text-sm text-text-muted">
          {t('offerUntil', {
            date: format.dateTime(new Date(`${answer.until}T12:00:00Z`), {
              day: 'numeric',
              month: 'short',
              timeZone: 'UTC',
            }),
          })}
        </p>
      ) : null}
      {answer?.message ? (
        <p dir="auto" className="whitespace-pre-line text-sm text-text">
          {answer.message}
        </p>
      ) : null}
      {answer?.courses.length ? (
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer content-center font-bold text-primary">
            {t('menu')}
          </summary>
          <div className="flex flex-col gap-3 pt-1">
            {answer.courses.map((course) => (
              <div key={course.id}>
                <h5 className="font-bold text-text">{pickText(course.title, locale)}</h5>
                <ul className="flex flex-col gap-1.5">
                  {course.dishes.map((dish) => (
                    <li key={dish.id}>
                      <span className="text-text">{pickText(dish.name, locale)}</span>
                      {dish.allergens.length || dish.diets.length ? (
                        <span className="block text-text-muted">
                          {[
                            ...dish.diets.map((d) => td(d)),
                            ...(dish.allergens.length
                              ? [
                                  t('contains', {
                                    list: dish.allergens.map((a) => ta(a)).join(', '),
                                  }),
                                ]
                              : []),
                          ].join(' · ')}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ) : null}
      {live && answer?.can !== false ? (
        <Button
          variant={answer ? 'primary' : 'ghost'}
          className="mt-auto w-full"
          onClick={onChoose}
        >
          <UserPlus aria-hidden className="size-4" />
          {t('choose')}
        </Button>
      ) : null}
    </div>
  );
}
