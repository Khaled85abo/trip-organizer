'use client';

import { Check, ExternalLink, FileText, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  canChangeReceipt,
  canTakeBackReceipt,
  isOrganizerRole,
  receiptNumber,
  type ReceiptDecision,
} from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useFileUrls } from '@/lib/files/urls';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { receiptsKey, type ReceiptItem } from '@/lib/parse/company';
import type { Timeline } from '@/lib/parse/timeline';
import { firstName } from '@/components/chat/parts';
import { isPicture, StatusBadge, useDay, useMoney } from './parts';

/** One receipt, with its picture large, and what the reader can do with it. */
export function ReceiptDialog({
  receipt,
  timeline,
  onEdit,
  onClose,
}: {
  receipt: ReceiptItem;
  timeline: Timeline;
  onEdit: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('receipts');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const money = useMoney();
  const day = useDay();
  const { me, roster, trip } = timeline;
  const decide = useCloud('decideReceipts', [receiptsKey(trip.id)]);
  const remove = useCloud('deleteReceipt', [receiptsKey(trip.id)]);
  const [declining, setDeclining] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState('');
  const { data: files } = useFileUrls('Receipt', receipt.file ? receipt.id : null, 'full');
  const file = files?.[0];

  const mine = receipt.memberId === me.memberId;
  const member = roster.find((m) => m.id === receipt.memberId)?.displayName ?? '';
  // An organizer's own receipt is for another organizer, where there is one (D11).
  const others = roster.some((m) => m.id !== me.memberId && m.userId && isOrganizerRole(m.role));
  const mayDecide = me.isOrganizer && !(mine && others);
  const { status } = receipt;
  const busy = decide.isPending || remove.isPending;
  const error = decide.error ?? remove.error;
  const run = (decision: ReceiptDecision, close = true) =>
    decide.mutate(
      {
        tripId: trip.id,
        receiptIds: [receipt.id],
        decision,
        ...(decision === 'decline' ? { reason: reason.trim() } : {}),
      },
      { onSuccess: () => (close ? onClose() : setDeclining(false)) },
    );

  const footer = declining ? (
    <>
      <Button variant="secondary" onClick={() => setDeclining(false)}>
        {tc('cancel')}
      </Button>
      <Button disabled={busy || !reason.trim()} onClick={() => run('decline')}>
        {t('decline')}
      </Button>
    </>
  ) : mayDecide ? (
    status === 'sent' ? (
      <>
        <Button variant="secondary" disabled={busy} onClick={() => setDeclining(true)}>
          <X aria-hidden className="size-4" />
          {t('decline')}
        </Button>
        <Button disabled={busy} onClick={() => run('approve')}>
          <Check aria-hidden className="size-4" />
          {t('approve')}
        </Button>
      </>
    ) : (
      <>
        <Button variant="secondary" disabled={busy} onClick={() => run('undo', false)}>
          <RotateCcw aria-hidden className="size-4" />
          {t('undo')}
        </Button>
        {status === 'approved' ? (
          <Button disabled={busy} onClick={() => run('pay')}>
            <Check aria-hidden className="size-4" />
            {t('paidBack')}
          </Button>
        ) : null}
      </>
    )
  ) : undefined;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={<bdi>{receipt.what}</bdi>}
      description={mine ? undefined : <bdi>{member}</bdi>}
      closeLabel={tc('close')}
      size="lg"
      footer={footer}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-3xl font-extrabold tabular-nums">{money.one(receipt)}</p>
          <StatusBadge status={status} />
        </div>
        <p className="text-sm text-text-muted">
          {day(receipt.day)} · {t('number', { number: receiptNumber(receipt.number) })}
        </p>
        {receipt.note ? <p dir="auto">{receipt.note}</p> : null}
        {status === 'declined' && receipt.reason ? (
          <Notice>
            {t('declinedBecause')} <bdi>{receipt.reason}</bdi>
          </Notice>
        ) : null}
        {declining ? (
          <Field label={t('reason')} hint={t('reasonHint', { name: firstName(member) })}>
            <TextInput
              autoFocus
              dir="auto"
              maxLength={200}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        ) : null}
        {mine && me.isOrganizer && !mayDecide && status === 'sent' ? (
          <Notice>{t('ownWaits')}</Notice>
        ) : null}
        {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}

        {file ? (
          <a
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={isPicture(receipt) ? t('openPicture') : t('openPdf')}
            className="block overflow-hidden rounded-control bg-surface-sunken ring-1 ring-inset ring-border/60"
          >
            {isPicture(receipt) ? (
              // eslint-disable-next-line @next/next/no-img-element -- a signed, expiring URL from our own file store
              <img
                src={file.url}
                alt=""
                width={file.width}
                height={file.height}
                className="mx-auto max-h-[52dvh] w-auto object-contain"
              />
            ) : (
              <span className="flex min-h-16 items-center gap-3 px-4 font-bold">
                <FileText aria-hidden className="size-6 text-text-muted" />
                <span className="flex-1">{t('openPdf')}</span>
                <ExternalLink aria-hidden className="size-4 text-text-muted" />
              </span>
            )}
          </a>
        ) : null}

        {mine && canTakeBackReceipt(status) ? (
          <div className="flex flex-wrap gap-2">
            {canChangeReceipt(status) && trip.status !== 'archived' ? (
              <Button variant="secondary" disabled={busy} onClick={onEdit}>
                <Pencil aria-hidden className="size-4" />
                {t('change')}
              </Button>
            ) : null}
            {removing ? (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => remove.mutate({ receiptId: receipt.id }, { onSuccess: onClose })}
              >
                <Trash2 aria-hidden className="size-4" />
                {t('takeBackSure')}
              </Button>
            ) : (
              <Button variant="ghost" disabled={busy} onClick={() => setRemoving(true)}>
                <Trash2 aria-hidden className="size-4" />
                {status === 'sent' ? t('takeBack') : tc('remove')}
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
