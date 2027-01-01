import { z } from 'zod';
import { interests, MAX_INTERESTS } from '../commonGround';
import { objectIdSchema } from './ids';

/**
 * Photos, the documents vault, the cover photo and the who's-who card
 * (docs/04-features.md#photos-p3, #documents-vault-p3, #whos-who-p3).
 * Files arrive through the upload endpoint first; these inputs refer to the
 * upload by its id.
 */
/** Photos and videos share the wall; a video is a `Photo` with `mediaType: 'video'`. */
export const mediaTypes = ['photo', 'video'] as const;
export type MediaType = (typeof mediaTypes)[number];

export const addPhotoInputSchema = z.strictObject({
  tripId: objectIdSchema,
  uploadId: objectIdSchema,
  activityId: objectIdSchema.optional(),
  caption: z.string().trim().max(280).optional(),
});
export type AddPhotoInput = z.infer<typeof addPhotoInputSchema>;

export const documentKinds = [
  'ticket',
  'boarding_pass',
  'voucher',
  'insurance',
  'menu',
  'packing',
  'other',
] as const;
export type DocumentKind = (typeof documentKinds)[number];

export const saveDocumentInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    documentId: objectIdSchema.optional(),
    /** Set for a personal document (a member's own ticket); empty for one the whole group sees. */
    memberId: objectIdSchema.optional(),
    activityId: objectIdSchema.nullable().optional(),
    kind: z.enum(documentKinds),
    title: z.string().trim().min(1).max(120),
    note: z.string().trim().max(500).optional(),
    /** A new file for the document. Keeps the current file when omitted on edit. */
    uploadId: objectIdSchema.optional(),
    /** Text to show as a QR code: a ticket or booking code. */
    qrPayload: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.documentId || v.uploadId || v.qrPayload, {
    message: 'Add a file or a code',
    path: ['uploadId'],
  });
export type SaveDocumentInput = z.input<typeof saveDocumentInputSchema>;

export const setTripCoverInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** A new cover; `null` removes it; omitted keeps it (to change only the accent). */
  uploadId: objectIdSchema.nullable().optional(),
  /** Use the photo's colour as the trip's accent. */
  useAccent: z.boolean().default(false),
});

/** Short prompts a member may answer on their who's-who card (also used by icebreakers later). */
export const funFactPrompts = [
  'hometown',
  'askMeAbout',
  'favouriteSnack',
  'hiddenTalent',
  'dreamDestination',
] as const;
export type FunFactPrompt = (typeof funFactPrompts)[number];

export const saveMyCardInputSchema = z.strictObject({
  tripId: objectIdSchema,
  about: z.string().trim().max(280).optional(),
  funFacts: z.partialRecord(z.enum(funFactPrompts), z.string().trim().max(140)).optional(),
  /** What I like (docs/plans/in-good-company.md, section 2): from the list, so that two languages meet. */
  interests: z
    .array(z.enum(interests))
    .max(MAX_INTERESTS)
    .transform((list) => [...new Set(list)])
    .optional(),
  /** Show my phone and email to the other members of this trip. */
  shareContact: z.boolean().optional(),
  /** A new photo, or `null` to remove it. */
  photoUploadId: objectIdSchema.nullable().optional(),
});
export type SaveMyCardInput = z.input<typeof saveMyCardInputSchema>;
