/**
 * Receipts the organizers pay back (docs/plans/in-good-company.md, section 7):
 * where one stands, what may happen to it next, and the sums. No money moves
 * here, and one currency is never turned into another.
 */
export const receiptStatuses = ['sent', 'approved', 'declined', 'paid'] as const;
export type ReceiptStatus = (typeof receiptStatuses)[number];

export const receiptDecisions = ['approve', 'decline', 'pay', 'undo'] as const;
export type ReceiptDecision = (typeof receiptDecisions)[number];

/** Enough for a long trip, and a limit for a runaway phone. */
export const MAX_RECEIPTS_PER_MEMBER = 60;
/** Receipts are deleted this many days after their trip is archived (D12). */
export const RECEIPTS_KEPT_DAYS = 90;
/** The largest amount one receipt can have. */
export const MAX_RECEIPT_AMOUNT = 100_000_000;

const next: Record<ReceiptDecision, Partial<Record<ReceiptStatus, ReceiptStatus>>> = {
  approve: { sent: 'approved', declined: 'approved' },
  decline: { sent: 'declined', approved: 'declined' },
  pay: { approved: 'paid' },
  // One step back, for a slip of the finger.
  undo: { approved: 'sent', declined: 'sent', paid: 'approved' },
};

/** Where a receipt stands after a decision; null when that makes no sense for it now. */
export const afterDecision = (
  status: ReceiptStatus,
  decision: ReceiptDecision,
): ReceiptStatus | null => next[decision][status] ?? null;

/** Its member may change a receipt or take it back until it is decided; a declined one can go too. */
export const canChangeReceipt = (status: ReceiptStatus) => status === 'sent';
export const canTakeBackReceipt = (status: ReceiptStatus) =>
  status === 'sent' || status === 'declined';

/** Money to a thousandth: the smallest coin of any currency, and never `0.1 + 0.2`. */
export const roundMoney = (amount: number) => Math.round(amount * 1000) / 1000;

export interface Money {
  amount: number;
  currency: string;
}

/** One sum per currency, the order the currencies first appear in. */
export function sumsOf(items: readonly Money[]): Money[] {
  const sums = new Map<string, number>();
  for (const { amount, currency } of items)
    sums.set(currency, (sums.get(currency) ?? 0) + Math.round(amount * 1000));
  return [...sums].map(([currency, thousandths]) => ({ currency, amount: thousandths / 1000 }));
}

/** The number that ties a line in finance's list to its picture. */
export const receiptNumber = (n: number) => String(n).padStart(3, '0');
