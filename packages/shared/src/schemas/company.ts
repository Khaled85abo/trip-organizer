import { z } from 'zod';
import { knownCurrencies } from '../places/practical';
import { MAX_RECEIPT_AMOUNT, receiptDecisions, roundMoney } from '../receipts';
import { playlistOf } from '../soundtrack';
import { stripBidiControls } from './common';
import { objectIdSchema } from './ids';

/**
 * In good company (docs/plans/in-good-company.md): inputs of the Cloud
 * functions behind the soundtrack and the receipts.
 */

/** One line of somebody's own words, without what turns text around. */
const line = (max: number) =>
  z
    .string()
    .overwrite((s) => stripBidiControls(s).replace(/\s+/g, ' '))
    .trim()
    .max(max);

// --- The trip's soundtrack (I39) ---------------------------------------------------

export const addSongInputSchema = z.strictObject({
  tripId: objectIdSchema,
  title: line(120).min(1),
  artist: line(120).optional(),
  /** Why this one. */
  note: line(200).optional(),
});

export const songIdInputSchema = z.strictObject({ songId: objectIdSchema });

export const heartSongInputSchema = z.strictObject({ songId: objectIdSchema, on: z.boolean() });

export const savePlaylistInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** A link to a known music service; null takes it away. */
  url: z
    .string()
    .max(500)
    .transform((link, ctx) => {
      const playlist = playlistOf(link);
      if (playlist) return playlist.url;
      ctx.addIssue({ code: 'custom', message: 'Not a link to a known music service' });
      return z.NEVER;
    })
    .nullable(),
});

// --- Receipts the organizers pay back (I42) ------------------------------------------

const currencySchema = z.string().refine((c) => knownCurrencies.includes(c), 'Unknown currency');

export const saveReceiptRulesInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Null turns receipts off; those already sent stay until they are deleted. */
  rules: z
    .strictObject({
      /** What the organizers count in: the form starts with it. */
      currency: currencySchema,
      /** What they pay back, in their own words (*Meals up to 150 kr*). */
      note: line(200).optional(),
    })
    .nullable(),
});

/** What members read of it, on the trip. */
export interface ReceiptRules {
  currency: string;
  note?: string;
}

export const saveReceiptInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    /** To change one that is not decided yet. */
    receiptId: objectIdSchema.optional(),
    /** A photo or a PDF (`purpose: document`). */
    uploadId: objectIdSchema.optional(),
    amount: z.number().max(MAX_RECEIPT_AMOUNT).transform(roundMoney).pipe(z.number().positive()),
    currency: currencySchema,
    what: line(120).min(1),
    /** The day on the receipt. */
    day: z.iso.date(),
    note: line(300).optional(),
  })
  .refine((input) => input.receiptId || input.uploadId, {
    path: ['uploadId'],
    message: 'Add a photo or a PDF',
  });

export const receiptIdInputSchema = z.strictObject({ receiptId: objectIdSchema });

export const decideReceiptsInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    receiptIds: z.array(objectIdSchema).min(1).max(100),
    decision: z.enum(receiptDecisions),
    /** Why it is declined; its member reads it. */
    reason: line(200).optional(),
  })
  .refine((input) => input.decision !== 'decline' || input.reason, {
    path: ['reason'],
    message: 'Say why',
  });
