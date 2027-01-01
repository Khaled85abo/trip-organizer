'use client';

import { Camera, FileText } from 'lucide-react';
import { useLocale, useNow, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { roundMoney, utcToZonedDate } from '@trip-organizer/shared';
import { UploadButton } from '@/components/files/UploadButton';
import { CurrencySelect } from '@/components/prepared/CurrencySelect';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { receiptsKey, type ReceiptItem } from '@/lib/parse/company';
import type { Timeline } from '@/lib/parse/timeline';
import { formatExact, readAmount } from '@/lib/prepared/money';
import { isPicture } from './parts';

/** A receipt to send, or one to change while nobody has decided on it. */
export function ReceiptForm({
  timeline,
  receipt,
  onClose,
}: {
  timeline: Timeline;
  receipt: ReceiptItem | null;
  onClose: () => void;
}) {
  const t = useTranslations('receipts.form');
  const tc = useTranslations('common');
  const tr = useTranslations();
  const locale = useLocale();
  const now = useNow();
  const { trip } = timeline;
  const save = useCloud('saveReceipt', [receiptsKey(trip.id)]);
  const [upload, setUpload] = useState<{ id: string; name: string; url: string | null } | null>(
    null,
  );
  const [amount, setAmount] = useState(receipt ? String(receipt.amount) : '');
  const [currency, setCurrency] = useState(
    receipt?.currency ?? trip.receipts?.currency ?? trip.settings.currency,
  );
  const [what, setWhat] = useState(receipt?.what ?? '');
  const [day, setDay] = useState(receipt?.day ?? utcToZonedDate(now, trip.timeZone));
  const [note, setNote] = useState(receipt?.note ?? '');
  const [problem, setProblem] = useState<'needPhoto' | 'needAmount' | 'needWhat' | null>(null);

  const url = upload?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  const read = readAmount(amount);
  const typed = read === null ? null : roundMoney(read);
  const send = () => {
    const missing =
      !receipt && !upload ? 'needPhoto' : !typed ? 'needAmount' : !what.trim() ? 'needWhat' : null;
    setProblem(missing);
    if (missing) return;
    save.mutate(
      {
        tripId: trip.id,
        ...(receipt ? { receiptId: receipt.id } : {}),
        ...(upload ? { uploadId: upload.id } : {}),
        amount: typed!,
        currency,
        what: what.trim(),
        day,
        ...(note.trim() ? { note: note.trim() } : {}),
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={receipt ? t('editTitle') : t('title')}
      description={trip.receipts?.note ? <bdi>{trip.receipts.note}</bdi> : undefined}
      closeLabel={tc('close')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button onClick={send} disabled={save.isPending} aria-busy={save.isPending || undefined}>
            {receipt ? tc('save') : t('send')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {upload ? (
            upload.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- the member's own file, still on the phone
              <img
                src={upload.url}
                alt=""
                className="size-20 shrink-0 rounded-control object-cover ring-1 ring-inset ring-border/60"
              />
            ) : (
              <span className="grid size-20 shrink-0 place-items-center rounded-control bg-surface-sunken text-text-muted">
                <FileText aria-hidden className="size-7" />
              </span>
            )
          ) : receipt && isPicture(receipt) ? (
            <SecureImage
              objectClass="Receipt"
              objectId={receipt.id}
              alt=""
              className="size-20 shrink-0 rounded-control"
            />
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="font-bold">{t('photo')}</p>
            <UploadButton
              tripId={trip.id}
              purpose="document"
              label={upload || receipt ? t('otherPhoto') : t('choosePhoto')}
              icon={<Camera aria-hidden className="size-4" />}
              onUploaded={(result, file) => {
                setProblem(null);
                setUpload({
                  id: result.uploadId,
                  name: file.name,
                  url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
                });
              }}
            />
            {upload && !upload.url ? (
              <p className="truncate text-sm text-text-muted">
                <bdi>{upload.name}</bdi>
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t('amount')}
            hint={typed ? <bdi>{formatExact(typed, currency, locale)}</bdi> : undefined}
          >
            <TextInput
              inputMode="decimal"
              dir="ltr"
              value={amount}
              placeholder="149.50"
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label={t('currency')}>
            <CurrencySelect value={currency} onChange={setCurrency} />
          </Field>
        </div>
        <Field label={t('what')}>
          <TextInput
            dir="auto"
            maxLength={120}
            value={what}
            placeholder={t('whatPlaceholder')}
            onChange={(e) => setWhat(e.target.value)}
          />
        </Field>
        <Field label={t('day')}>
          <TextInput
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        </Field>
        <Field label={t('note')} optional optionalLabel={tc('optional')}>
          <TextInput
            dir="auto"
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {problem ? <Notice tone="danger">{t(problem)}</Notice> : null}
        {save.error ? (
          <Notice tone="danger">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
        ) : null}
      </div>
    </Dialog>
  );
}
