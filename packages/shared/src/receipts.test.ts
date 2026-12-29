import { describe, expect, it } from 'vitest';
import { afterDecision, canTakeBackReceipt, receiptNumber, roundMoney, sumsOf } from './receipts';
import { decideReceiptsInputSchema, saveReceiptInputSchema } from './schemas/company';

describe('a receipt', () => {
  it('goes from sent to approved to paid, and back one step at a time', () => {
    expect(afterDecision('sent', 'approve')).toBe('approved');
    expect(afterDecision('approved', 'pay')).toBe('paid');
    expect(afterDecision('paid', 'undo')).toBe('approved');
    expect(afterDecision('approved', 'undo')).toBe('sent');
  });

  it('is not paid before it is approved, nor declined once it is paid', () => {
    expect(afterDecision('sent', 'pay')).toBeNull();
    expect(afterDecision('declined', 'pay')).toBeNull();
    expect(afterDecision('paid', 'decline')).toBeNull();
    expect(afterDecision('sent', 'undo')).toBeNull();
  });

  it('can be taken back until it is approved', () => {
    expect((['sent', 'approved', 'declined', 'paid'] as const).map(canTakeBackReceipt)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('has a number finance can sort by', () => {
    expect([1, 42, 1200].map(receiptNumber)).toEqual(['001', '042', '1200']);
  });
});

describe('sums', () => {
  it('stay apart by currency, and add up to the coin', () => {
    expect(
      sumsOf([
        { amount: 0.1, currency: 'EUR' },
        { amount: 149.5, currency: 'SEK' },
        { amount: 0.2, currency: 'EUR' },
      ]),
    ).toEqual([
      { currency: 'EUR', amount: 0.3 },
      { currency: 'SEK', amount: 149.5 },
    ]);
    expect(sumsOf([])).toEqual([]);
    expect(roundMoney(1.0049999)).toBe(1.005);
  });
});

describe('what is sent', () => {
  const receipt = {
    tripId: 'abcdefghij',
    uploadId: 'upload1234',
    amount: 149.5,
    currency: 'SEK',
    what: 'Lunch',
    day: '2027-06-11',
  };
  it('needs a picture the first time, a real amount and a currency there is', () => {
    const ok = (extra: object) =>
      saveReceiptInputSchema.safeParse({ ...receipt, ...extra }).success;
    expect(ok({})).toBe(true);
    expect(ok({ uploadId: undefined })).toBe(false);
    expect(ok({ uploadId: undefined, receiptId: 'receipt123' })).toBe(true);
    expect(ok({ amount: 0 })).toBe(false);
    expect(ok({ amount: -5 })).toBe(false);
    expect(ok({ currency: 'XXQ' })).toBe(false);
    expect(ok({ what: ' ' })).toBe(false);
    expect(ok({ day: '11 June' })).toBe(false);
  });

  it('says why when it is declined', () => {
    const ok = (extra: object) =>
      decideReceiptsInputSchema.safeParse({
        tripId: 'abcdefghij',
        receiptIds: ['receipt123'],
        ...extra,
      }).success;
    expect(ok({ decision: 'approve' })).toBe(true);
    expect(ok({ decision: 'decline' })).toBe(false);
    expect(ok({ decision: 'decline', reason: 'No alcohol' })).toBe(true);
  });
});
