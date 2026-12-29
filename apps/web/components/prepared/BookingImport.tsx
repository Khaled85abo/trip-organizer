'use client';

import { ArrowLeft, Check, FileText, FileUp, Info, Pencil, Plus, X } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type DragEvent } from 'react';
import {
  pickText,
  saveActivityInputSchema,
  stepKind,
  utcToZonedDate,
} from '@trip-organizer/shared';
import { ModuleArt } from '@/components/art/ModuleArt';
import { ActivityEditor, endDateOf, inputFrom, type Draft } from '@/components/plan/ActivityEditor';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select, Switch } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { RowArt } from '@/components/ui/RowCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { bookingFiles, readBookings } from '@/lib/bookings/read';
import { bookingKinds, type Booking, type BookingKind } from '@/lib/bookings/types';
import { cx } from '@/lib/cx';
import { uploadFile } from '@/lib/files/upload';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { timelineKey, useTimeline } from '@/lib/parse/timeline';
import { route } from '@/lib/text/bidi';
import { alreadyPlanned, draftOf, isLeg, stepOf, wall } from './bookingDrafts';

interface Row {
  id: string;
  fileId: string;
  booking: Booking;
  state: 'new' | 'busy' | 'added';
  activityId?: string;
  problem?: string;
}
interface Paper {
  id: string;
  fileId: string;
  file: File;
  state: 'new' | 'busy' | 'kept';
  problem?: string;
}

const MAX_FILES = 20;
const keyOf = ({ kind, start, vehicle, title }: Booking) =>
  [kind, start.instant ?? `${start.date} ${start.time}`, vehicle, title].join('|');

/**
 * Bookings out of the organizer's own files (docs/plans/well-prepared.md,
 * section 5): emails, calendar files, saved pages and Wallet passes are read
 * here in the browser and shown one by one. Nothing is in the plan, or leaves
 * the phone, before the organizer adds it.
 */
export function BookingImport({ tripId }: { tripId: string }) {
  const t = useTranslations('bookings');
  const te = useTranslations();
  const ts = useTranslations('steps.kinds');
  const locale = useLocale();
  const format = useFormatter();
  const queryClient = useQueryClient();
  const { sessionToken } = useParseSession();
  const { data: timeline } = useTimeline(tripId);
  const [rows, setRows] = useState<Row[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [notes, setNotes] = useState<{ id: string; text: string }[]>([]);
  const [reading, setReading] = useState(false);
  const [showReferences, setShowReferences] = useState(false);
  const [editing, setEditing] = useState<{ row: Row; draft: Draft } | null>(null);
  const [addingAll, setAddingAll] = useState(false);

  if (!timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!timeline.me.isOrganizer) return <EmptyState title={t('organizersOnly')} />;
  const { trip, me, activities } = timeline;
  const timeZone = trip.timeZone;
  const archived = trip.status === 'archived';

  const read = async (files: File[]) => {
    setReading(true);
    const found: Row[] = [];
    const kept: Paper[] = [];
    const said: { id: string; text: string }[] = [];
    for (const file of files.slice(0, MAX_FILES)) {
      const fileId = crypto.randomUUID();
      const result = await readBookings(file).catch(() => ({
        bookings: [],
        papers: [],
        unknown: true,
      }));
      found.push(
        ...result.bookings.map((booking) => ({
          id: crypto.randomUUID(),
          fileId,
          booking,
          state: 'new' as const,
        })),
      );
      kept.push(
        ...result.papers.map((paper) => ({
          id: crypto.randomUUID(),
          fileId,
          file: paper,
          state: 'new' as const,
        })),
      );
      if (!result.bookings.length && !result.papers.length)
        said.push({
          id: fileId,
          text: t(result.unknown ? 'unknownFile' : 'nothing', { name: file.name }),
        });
    }
    setRows((before) => {
      // The same file twice, or the same flight in two emails, is there once.
      const known = new Set(before.map((r) => keyOf(r.booking)));
      const fresh = found.filter((r) => {
        const key = keyOf(r.booking);
        if (known.has(key)) return false;
        known.add(key);
        return true;
      });
      return [...before, ...fresh].sort((a, b) =>
        startKey(a.booking).localeCompare(startKey(b.booking)),
      );
    });
    setPapers((before) => [
      ...before,
      ...kept.filter(
        (p) => !before.some((b) => b.file.name === p.file.name && b.file.size === p.file.size),
      ),
    ]);
    setNotes(said);
    setReading(false);
  };
  const startKey = (b: Booking) => {
    const { date, time } = wall(b.start, timeZone);
    return `${date} ${time ?? ''}`;
  };

  const titleOf = (b: Booking): string => {
    const where = b.to?.name ?? null;
    if (b.title && !isLeg(b.kind) && b.kind !== 'checkIn' && b.kind !== 'checkOut') return b.title;
    if (isLeg(b.kind) && where && where !== b.from?.name)
      return t(`titles.${b.kind as 'flight'}`, { to: where });
    if ((b.kind === 'checkIn' || b.kind === 'checkOut') && b.place)
      return t(`titles.${b.kind}`, { place: b.place.name });
    return b.title ?? b.place?.name ?? ts(`${stepOf(b, timeZone) as 'hotel'}.name`);
  };
  const draftFor = (b: Booking) =>
    draftOf(b, timeZone, {
      title: titleOf(b),
      reference: showReferences ? b.reference : null,
      note: [
        showReferences && b.reference && !isLeg(b.kind) && b.kind !== 'event'
          ? t('referenceLine', { reference: b.reference })
          : null,
        b.phone && b.kind !== 'meal' ? t('phoneLine', { phone: b.phone }) : null,
      ]
        .filter(Boolean)
        .join('\n'),
    });

  const patch = (id: string, part: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const refresh = () => queryClient.invalidateQueries({ queryKey: timelineKey(tripId) });

  /** The step is there; a reference nobody else should see goes to the organizer's own documents. */
  const added = async (row: Row, activityId: string) => {
    patch(row.id, { state: 'added', activityId, problem: undefined });
    const { reference } = row.booking;
    if (!reference || showReferences) return;
    try {
      await cloud(
        'saveDocument',
        {
          tripId,
          memberId: me.memberId,
          activityId,
          kind: 'voucher',
          title: t('referenceTitle', { title: titleOf(row.booking) }).slice(0, 120),
          qrPayload: reference,
        },
        sessionToken,
      );
    } catch {
      patch(row.id, { problem: t('referenceLost', { reference }) });
    }
  };
  const add = async (row: Row) => {
    const parsed = saveActivityInputSchema.safeParse(
      inputFrom(draftFor(row.booking), tripId, timeZone),
    );
    if (!parsed.success) return patch(row.id, { problem: t('incomplete') });
    patch(row.id, { state: 'busy', problem: undefined });
    try {
      const saved = await cloud<{ activityId: string }>('saveActivity', parsed.data, sessionToken);
      await added(row, saved.activityId);
    } catch (error) {
      patch(row.id, { state: 'new', problem: te(errorKey(error) as 'errors.GENERIC') });
    }
  };

  const days = [trip.startDate, trip.endDate].map((d) => utcToZonedDate(new Date(d), timeZone));
  const checked = rows.map((row) => {
    const { booking } = row;
    const { date, time } = wall(booking.start, timeZone);
    const twin =
      row.state === 'added'
        ? null
        : alreadyPlanned(
            booking,
            activities.filter((a) => !rows.some((r) => r.activityId === a.id)),
            timeZone,
            titleOf(booking),
          );
    const warnings = [
      booking.cancelled ? t('warnings.cancelled') : null,
      twin ? t('warnings.twin', { title: pickText(twin.title, locale) }) : null,
      date < days[0]! || date > days[1]! ? t('warnings.outside') : null,
      !time && !(booking.kind === 'event' || booking.kind === 'other' || isLeg(booking.kind))
        ? t('warnings.noTime')
        : null,
      time && !booking.start.instant && (isLeg(booking.kind) || booking.kind === 'other')
        ? t('warnings.noZone')
        : null,
    ].filter((w) => w !== null);
    return { row, warnings, ready: row.state === 'new' && !booking.cancelled && !twin };
  });
  const ready = checked.filter((c) => c.ready).map((c) => c.row);
  const addAll = async () => {
    setAddingAll(true);
    for (const row of ready) await add(row);
    await refresh();
    setAddingAll(false);
  };

  const keep = async (paper: Paper) => {
    const set = (part: Partial<Paper>) =>
      setPapers((all) => all.map((p) => (p.id === paper.id ? { ...p, ...part } : p)));
    set({ state: 'busy', problem: undefined });
    try {
      const { uploadId } = await uploadFile(paper.file, {
        tripId,
        purpose: 'document',
        sessionToken: sessionToken ?? '',
      });
      await cloud(
        'saveDocument',
        {
          tripId,
          memberId: me.memberId,
          // The step that came out of the same email.
          activityId: rows.find((r) => r.fileId === paper.fileId && r.activityId)?.activityId,
          kind: 'ticket',
          title: paper.file.name.replace(/\.pdf$/i, '').slice(0, 120) || 'PDF',
          uploadId,
        },
        sessionToken,
      );
      set({ state: 'kept' });
    } catch {
      set({ state: 'new', problem: t('notKept') });
    }
  };

  const when = (draft: Draft) => {
    const options = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' } as const;
    const clock = { ...options, hour: 'numeric', minute: '2-digit' } as const;
    if (draft.allDay) return format.dateTime(new Date(`${draft.date}T12:00:00Z`), options);
    const start = new Date(`${draft.date}T${draft.startTime}:00Z`);
    return draft.endTime
      ? format.dateTimeRange(start, new Date(`${endDateOf(draft)}T${draft.endTime}:00Z`), clock)
      : format.dateTime(start, clock);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link
        href={`/trips/${tripId}/plan`}
        className="-my-2 inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-text-muted hover:text-text"
      >
        <ArrowLeft aria-hidden className="size-4 rtl:rotate-180" />
        {t('back')}
      </Link>
      <PageHero art="ticket" title={t('title')} tagline={t('tagline')} />

      {archived ? (
        <Notice>{t('archived')}</Notice>
      ) : (
        <DropZone reading={reading} onFiles={(files) => void read(files)} />
      )}
      {notes.length ? (
        <Notice>
          <ul className="flex flex-col gap-1">
            {notes.map((n) => (
              <li key={n.id}>{n.text}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      {rows.length ? (
        <section aria-labelledby="found" className="flex flex-col gap-3">
          <SectionHeading
            id="found"
            title={t('found', { count: rows.length })}
            hint={t('foundHint')}
          />
          {rows.some((r) => r.booking.reference) ? (
            <div className="card p-4 sm:p-5">
              <Switch
                label={t('showReferences')}
                description={t(showReferences ? 'referencesShown' : 'referencesHidden')}
                checked={showReferences}
                onChange={setShowReferences}
              />
            </div>
          ) : null}
          <ul className="flex flex-col gap-3">
            {checked.map(({ row, warnings, ready: sound }) => {
              const { booking } = row;
              const draft = draftFor(booking);
              const kind = stepKind(stepOf(booking, timeZone))!;
              const title = titleOf(booking);
              const facts = [
                [booking.operator, booking.vehicle].filter(Boolean).join(' · '),
                isLeg(booking.kind)
                  ? booking.from && booking.to
                    ? route([booking.from.name, booking.to.name], locale)
                    : (booking.from ?? booking.to)?.name
                  : [booking.place?.name, booking.place?.address]
                      .filter((v) => v && v !== title)
                      .join(', '),
                booking.reference ? t('referenceLine', { reference: booking.reference }) : null,
              ].filter(Boolean);
              return (
                <li key={row.id} className="card flex flex-col gap-3 p-4 sm:p-5">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <RowArt art={kind.art} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="text-sm tabular-nums text-text-muted">{when(draft)}</span>
                      <h4 className="break-words font-bold leading-snug text-text">
                        <bdi>{title}</bdi>
                      </h4>
                      {facts.map((fact) => (
                        <span key={fact} className="break-words text-sm text-text-muted">
                          <bdi>{fact}</bdi>
                        </span>
                      ))}
                    </div>
                    {row.state === 'added' ? (
                      <Badge tone="success">
                        <Check aria-hidden className="size-3.5" />
                        {t('added')}
                      </Badge>
                    ) : (
                      <IconButton
                        icon={<X />}
                        label={t('leaveOut', { title })}
                        onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))}
                      />
                    )}
                  </div>
                  {row.state !== 'added' && warnings.length ? (
                    <ul className="flex flex-col gap-1">
                      {warnings.map((w) => (
                        <li key={w} className="flex items-start gap-2 text-sm text-text">
                          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {row.problem ? <Notice tone="danger">{row.problem}</Notice> : null}
                  {row.state === 'added' ? null : (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant={sound || row.state === 'busy' ? 'primary' : 'secondary'}
                        onClick={() => void add(row).then(refresh)}
                        disabled={row.state === 'busy' || addingAll}
                      >
                        <Plus aria-hidden className="size-4" />
                        {t('add')}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setEditing({ row, draft })}
                        disabled={row.state === 'busy' || addingAll}
                      >
                        <Pencil aria-hidden className="size-4" />
                        {t('change')}
                      </Button>
                      <Select
                        aria-label={t('kindOf', { title })}
                        value={booking.kind}
                        onChange={(e) =>
                          patch(row.id, {
                            booking: { ...booking, kind: e.target.value as BookingKind },
                            problem: undefined,
                          })
                        }
                        className="w-auto! min-w-36"
                      >
                        {bookingKinds.map((k) => (
                          <option key={k} value={k}>
                            {t(`kinds.${k}`)}
                          </option>
                        ))}
                      </Select>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {ready.length > 1 ? (
            <Button
              size="lg"
              className="self-start"
              onClick={() => void addAll()}
              disabled={addingAll}
            >
              <Plus aria-hidden className="size-5" />
              {t('addAll', { count: ready.length })}
            </Button>
          ) : null}
          {rows.some((r) => r.state === 'added') ? (
            <Button asChild variant="secondary" className="self-start">
              <Link href={`/trips/${tripId}/plan`}>{t('toPlan')}</Link>
            </Button>
          ) : null}
        </section>
      ) : null}

      {papers.length ? (
        <section aria-labelledby="papers" className="flex flex-col gap-3">
          <SectionHeading id="papers" title={t('papers')} hint={t('papersHint')} />
          <ul className="flex flex-col gap-3">
            {papers.map((paper) => (
              <li key={paper.id} className="card flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <FileText aria-hidden className="size-6 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 break-words font-semibold text-text">
                    <bdi>{paper.file.name}</bdi>
                  </span>
                  {paper.state === 'kept' ? (
                    <Badge tone="success">
                      <Check aria-hidden className="size-3.5" />
                      {t('kept')}
                    </Badge>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => void keep(paper)}
                      disabled={paper.state === 'busy'}
                    >
                      {t('keep')}
                    </Button>
                  )}
                </div>
                {paper.problem ? <Notice tone="danger">{paper.problem}</Notice> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="card p-4 sm:p-5">
        <summary className="min-h-8 cursor-pointer font-bold text-primary">{t('how')}</summary>
        <ul className="mt-3 flex list-disc flex-col gap-2 ps-5 leading-relaxed">
          {(['gmail', 'apple', 'outlook', 'pass', 'calendar'] as const).map((k) => (
            <li key={k}>{t(`howTo.${k}`)}</li>
          ))}
        </ul>
      </details>

      {editing ? (
        <ActivityEditor
          key={editing.row.id}
          open
          onOpenChange={(open) => !open && setEditing(null)}
          initial={editing.draft}
          tripId={tripId}
          timeZone={timeZone}
          organizerActions={timeline.actions}
          onSaved={(activityId) => void added(editing.row, activityId).then(refresh)}
        />
      ) : null}
    </div>
  );
}

/** Drop files here, or pick them. */
function DropZone({ reading, onFiles }: { reading: boolean; onFiles: (files: File[]) => void }) {
  const t = useTranslations('bookings');
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drag = (on: boolean) => (e: DragEvent) => {
    e.preventDefault();
    setOver(on);
  };
  return (
    <div
      onDragEnter={drag(true)}
      onDragOver={drag(true)}
      onDragLeave={drag(false)}
      onDrop={(e) => {
        drag(false)(e);
        const files = [...e.dataTransfer.files];
        if (files.length) onFiles(files);
      }}
      className={cx(
        'flex flex-col items-center gap-3 rounded-card border-2 border-dashed px-4 py-8 text-center transition-colors',
        over ? 'border-primary bg-primary-soft' : 'border-border-strong/50 bg-surface-raised/50',
      )}
    >
      <ModuleArt kind="folder" className="size-20" />
      <p className="max-w-sm font-semibold text-text">{t('drop')}</p>
      <Button onClick={() => input.current?.click()} disabled={reading}>
        <FileUp aria-hidden className="size-4" />
        {t(reading ? 'reading' : 'pick')}
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept={bookingFiles}
        className="sr-only"
        tabIndex={-1}
        aria-label={t('pick')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
      <p className="max-w-md text-sm text-text-muted">{t('private')}</p>
    </div>
  );
}
