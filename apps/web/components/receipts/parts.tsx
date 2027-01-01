'use client';

import { FileText } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { sumsOf, type Money, type ReceiptStatus } from '@trip-organizer/shared';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { RowCard } from '@/components/ui/RowCard';
import { SecureImage } from '@/components/ui/SecureImage';
import type { ReceiptItem } from '@/lib/parse/company';
import { formatExact } from '@/lib/prepared/money';
import { isolate } from '@/lib/text/bidi';

const tones: Record<ReceiptStatus, BadgeTone> = {
  sent: 'neutral',
  approved: 'primary',
  paid: 'success',
  // Said in words with its reason: nothing here is an alarm.
  declined: 'warning',
};

export function StatusBadge({ status }: { status: ReceiptStatus }) {
  const t = useTranslations('receipts.status');
  return <Badge tone={tones[status]}>{t(status)}</Badge>;
}

export const isPicture = (receipt: ReceiptItem) =>
  receipt.file?.contentType.startsWith('image/') ?? false;

/** "149,50 kr", and several currencies side by side. */
export function useMoney() {
  const locale = useLocale();
  const one = ({ amount, currency }: Money) => formatExact(amount, currency, locale);
  return { one, sums: (items: readonly Money[]) => sumsOf(items).map(one).join(' + ') };
}

export function useDay() {
  const format = useFormatter();
  return (day: string) =>
    format.dateTime(new Date(`${day}T12:00:00Z`), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
}

/** One receipt in a list: its picture, what it was for, how much and where it stands. */
export function ReceiptRow({
  receipt,
  by,
  onOpen,
  showStatus = true,
}: {
  receipt: ReceiptItem;
  /** Whose it is, in the organizers' lists. */
  by?: string;
  onOpen: () => void;
  showStatus?: boolean;
}) {
  const money = useMoney();
  const day = useDay();
  return (
    <RowCard
      onClick={onOpen}
      chevron={false}
      leading={
        isPicture(receipt) ? (
          <SecureImage
            objectClass="Receipt"
            objectId={receipt.id}
            alt=""
            className="size-14 rounded-control ring-1 ring-inset ring-border/60"
          />
        ) : (
          <span className="grid size-14 place-items-center rounded-control bg-surface-sunken text-text-muted">
            <FileText aria-hidden className="size-6" />
          </span>
        )
      }
      title={
        <span className="flex items-baseline justify-between gap-3">
          <span className="line-clamp-2 min-w-0">
            <bdi>{receipt.what}</bdi>
          </span>
          <span className="shrink-0 font-extrabold tabular-nums">{money.one(receipt)}</span>
        </span>
      }
      subtitle={
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span>{by ? `${isolate(by)} · ${day(receipt.day)}` : day(receipt.day)}</span>
          {showStatus ? <StatusBadge status={receipt.status} /> : null}
        </span>
      }
    />
  );
}
