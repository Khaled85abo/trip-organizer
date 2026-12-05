'use client';

import { Check, Plus, Ticket } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/lib/cx';
import { useDocuments, type DocumentItem } from '@/lib/parse/media';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { DocumentForm, DocumentRow, QrCodeSvg } from './DocumentsVault';

/** Events whose tickets get their own section even before there is one. */
const ticketedTypes = new Set(['transport', 'ticketed']);

/**
 * The tickets of one event, where the member needs them
 * (docs/04-features.md#documents-vault-p3): their own ticket and any group
 * ticket, with the QR code one tap away. Organizers add a ticket for each
 * member (a file or a code) or one for everyone, and see who still has none.
 * The same documents appear in the documents vault.
 */
export function EventTickets({
  tripId,
  activity,
  timeline,
}: {
  tripId: string;
  activity: TimelineActivity;
  timeline: Timeline;
}) {
  const t = useTranslations('tickets');
  const td = useTranslations('documents');
  const locale = useLocale();
  const { data: docs = [] } = useDocuments(tripId);
  const [qr, setQr] = useState<DocumentItem | null>(null);
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState<{ memberId?: string } | null>(null);
  const [editingDoc, setEditingDoc] = useState<DocumentItem | null>(null);
  const me = timeline.me;
  const here = docs.filter((d) => d.activityId === activity.id);
  const mine = here.filter((d) => d.memberId === me.memberId || !d.memberId);
  if (!ticketedTypes.has(activity.type) && !here.length && !me.isOrganizer) return null;

  const title = pickText(activity.title, locale);
  const travelling = timeline.roster.filter((m) => m.rsvp !== 'no');
  const withTicket = new Set(here.map((d) => d.memberId).filter(Boolean));
  const groupTicket = here.some((d) => !d.memberId);
  const canEdit = (d: DocumentItem) =>
    me.isOrganizer || (d.memberId === me.memberId && d.createdById === me.memberId);

  return (
    <section aria-labelledby={`tickets-${activity.id}`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-1">
        <h3 id={`tickets-${activity.id}`} className="text-2xl font-extrabold text-text">
          {t('title')}
        </h3>
        {me.isOrganizer ? (
          <Button variant="secondary" onClick={() => setManage(true)}>
            <Ticket aria-hidden className="size-4" />
            {t('manage', { have: withTicket.size, total: travelling.length })}
          </Button>
        ) : null}
      </div>
      {mine.length ? (
        <ul className="flex flex-col gap-2.5">
          {mine.map((d) => (
            <DocumentRow
              key={d.id}
              doc={d}
              timeline={timeline}
              owner={null}
              onQr={() => setQr(d)}
              onEdit={canEdit(d) ? () => setEditingDoc(d) : undefined}
            />
          ))}
        </ul>
      ) : (
        <div className="card flex flex-wrap items-center gap-3 p-4">
          <p className="min-w-0 flex-1 text-sm text-text-muted">
            {ticketedTypes.has(activity.type) ? t('noneYet') : t('none')}
          </p>
          <Button variant="ghost" onClick={() => setEditing({ memberId: me.memberId })}>
            <Plus aria-hidden className="size-4" />
            {t('addMine')}
          </Button>
        </div>
      )}

      {manage ? (
        <Dialog
          open
          onOpenChange={setManage}
          size="lg"
          title={t('manageTitle', { title })}
          description={t('manageBody')}
          closeLabel={td('close')}
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 rounded-card bg-surface-raised p-3 ring-1 ring-inset ring-border/60">
              <p className="min-w-0 flex-1 font-semibold text-text">
                {groupTicket ? t('groupHas') : t('groupNone')}
              </p>
              <Button variant="secondary" onClick={() => setEditing({})}>
                <Plus aria-hidden className="size-4" />
                {t('addGroup')}
              </Button>
            </div>
            <ul className="flex flex-col gap-1.5" aria-label={t('members')}>
              {travelling.map((m) => {
                const theirs = here.filter((d) => d.memberId === m.id);
                return (
                  <li key={m.id} className="flex items-center gap-3 rounded-card px-2 py-1.5">
                    <span
                      aria-hidden
                      className={cx(
                        'grid size-7 shrink-0 place-items-center rounded-pill',
                        theirs.length
                          ? 'bg-success text-on-success'
                          : 'bg-surface-sunken text-text-muted',
                      )}
                    >
                      {theirs.length ? (
                        <Check className="size-4" strokeWidth={3} />
                      ) : (
                        <Ticket className="size-3.5" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-text">
                      {m.displayName || '…'}
                      <span className="sr-only">
                        {theirs.length ? ` · ${t('has')}` : ` · ${t('hasNone')}`}
                      </span>
                    </span>
                    {theirs.map((d) => (
                      <Button
                        key={d.id}
                        variant="ghost"
                        onClick={() => setQr(d)}
                        disabled={!d.qrPayload}
                      >
                        {d.title}
                      </Button>
                    ))}
                    <Button variant="ghost" onClick={() => setEditing({ memberId: m.id })}>
                      <Plus aria-hidden className="size-4" />
                      <span className="sr-only">{t('addFor', { name: m.displayName })}</span>
                      <span aria-hidden>{t('add')}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        </Dialog>
      ) : null}

      {editing ? (
        <DocumentForm
          tripId={tripId}
          timeline={timeline}
          doc={null}
          onClose={() => setEditing(null)}
          preset={{
            activityId: activity.id,
            kind: 'ticket',
            title: t('ticketFor', { title }),
            ...(editing.memberId ? { memberId: editing.memberId } : { memberId: 'group' }),
          }}
        />
      ) : null}

      {qr?.qrPayload ? (
        <Dialog
          open
          onOpenChange={(o) => !o && setQr(null)}
          title={qr.title}
          closeLabel={td('close')}
        >
          <div className="flex flex-col items-center gap-3 rounded-control bg-[#FFFFFF] p-5 text-[#000000]">
            <QrCodeSvg payload={qr.qrPayload} label={td('qrLabel', { title: qr.title })} />
            <p className="select-all break-all text-center font-mono text-lg font-bold">
              {qr.qrPayload}
            </p>
          </div>
          <p className="mt-3 text-center text-sm text-text-muted">{td('qrHint')}</p>
        </Dialog>
      ) : null}
      {editingDoc ? (
        <DocumentForm
          key={editingDoc.id}
          tripId={tripId}
          timeline={timeline}
          doc={editingDoc}
          onClose={() => setEditingDoc(null)}
        />
      ) : null}
    </section>
  );
}
