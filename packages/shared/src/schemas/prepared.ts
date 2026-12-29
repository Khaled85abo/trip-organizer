import { z } from 'zod';
import type { FootprintLeg } from '../footprint';
import type { AllergenCode } from '../allergens';
import type { BookQuestion } from '../book';
import { menuSchema, type Course } from '../modules/configs';
import { contactSchema, partnerTokenSchema } from '../partners';
import { languageSchema, type TranslatableText } from './common';
import type { TripHoliday } from './companions';
import { objectIdSchema } from './ids';
import type { Accessibility, DietType } from './profile';

/**
 * Well prepared, well kept (docs/plans/well-prepared.md): the footprint, good
 * to know, asking venues, tags and the roll call, and the trip book. Inputs of
 * their Cloud functions; the server validates every one with these.
 */

// --- The trip's footprint (I11) ------------------------------------------------

export const tripFootprintInputSchema = z.strictObject({ tripId: objectIdSchema });

export interface TripFootprintLeg extends FootprintLeg {
  title: TranslatableText;
  startAt: string;
  from: string | null;
  to: string | null;
}
export interface TripFootprint {
  /** Members travelling: what the total is shared by. */
  people: number;
  legs: TripFootprintLeg[];
}

// --- Know before you go (I3) ---------------------------------------------------

export const goodToKnowInputSchema = z.strictObject({ tripId: objectIdSchema });
export const MAX_GOOD_TO_KNOW = 2000;
export const saveGoodToKnowInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Empty takes the notes away. */
  notes: z.string().trim().max(MAX_GOOD_TO_KNOW),
});

/** What one euro is in each currency, on the bank's day. */
export interface ExchangeRates {
  date: string;
  perEuro: Record<string, number>;
}
export interface GoodToKnow {
  notes: string | null;
  /** Null when holidays could not be looked up for this destination. */
  holidays: TripHoliday[] | null;
  rates: ExchangeRates | null;
}

// --- Ask several venues (I12) --------------------------------------------------

export const MAX_VENUES = 8;
export const MAX_OPEN_VENUE_REQUESTS = 5;
/** The links end this long after the date asked for. */
export const VENUE_LINK_DAYS = 7;

const money = z.strictObject({
  amount: z.number().positive().max(10_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export type VenueMoney = z.infer<typeof money>;

export const venueSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: z
    .email()
    .max(200)
    .transform((v) => v.toLowerCase()),
  locale: languageSchema,
});
export type Venue = z.infer<typeof venueSchema>;

const venuesSchema = z
  .array(venueSchema)
  .min(1)
  .max(MAX_VENUES)
  .refine((list) => new Set(list.map((v) => v.email)).size === list.length, 'Each address once');

export const askVenuesInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** The step it is for; its menu goes there when a venue is chosen. */
  activityId: objectIdSchema.optional(),
  title: z.string().trim().min(1).max(120),
  startAt: z.iso.datetime({ offset: true }),
  people: z.number().int().min(1).max(1000),
  /** At most this for each person. */
  budget: money.optional(),
  wishes: z.string().trim().max(1000).default(''),
  /** Show the group's needs as numbers, from members who share them with partners. */
  withNeeds: z.boolean().default(false),
  contact: contactSchema.default({}),
  venues: venuesSchema,
});
export type AskVenuesInput = z.input<typeof askVenuesInputSchema>;

export const addVenuesInputSchema = z.strictObject({
  requestId: objectIdSchema,
  venues: venuesSchema,
});
export const venueRequestIdInputSchema = z.strictObject({ requestId: objectIdSchema });
export const venueAskIdInputSchema = z.strictObject({ askId: objectIdSchema });
export const venueLinkInputSchema = z.strictObject({
  askId: objectIdSchema,
  sendEmail: z.boolean().default(true),
});
export const venueRequestsInputSchema = z.strictObject({ tripId: objectIdSchema });

export const venueViewInputSchema = z.strictObject({ token: partnerTokenSchema });
export const venueAnswerSchema = z.strictObject({
  can: z.boolean(),
  /** For each person. */
  price: money.optional(),
  courses: menuSchema.default([]),
  message: z.string().trim().max(1000).default(''),
  /** The offer stands until this day. */
  until: z.iso.date().optional(),
});
export type VenueAnswer = z.infer<typeof venueAnswerSchema>;
export const answerVenueInputSchema = z.strictObject({
  token: partnerTokenSchema,
  answer: venueAnswerSchema,
});

/** The group's needs as a venue sees them: numbers, never who. */
export interface VenueNeeds {
  diets: { diet: DietType; count: number }[];
  allergies: { code: AllergenCode; severe: boolean; count: number }[];
  intolerances: { code: AllergenCode; count: number }[];
  alcoholFree: number;
  access: { need: Exclude<keyof Accessibility, 'note'>; count: number }[];
  /** Members who keep their needs to themselves or the organizers. */
  notShared: number;
}

export interface VenueView {
  venue: string;
  title: string;
  startAt: string;
  timeZone: string;
  people: number;
  budget: VenueMoney | null;
  wishes: string;
  /** Asks for a menu: the request is for a meal. */
  meal: boolean;
  needs: VenueNeeds | null;
  contact: { name?: string; email?: string; phone?: string };
  /** The link and the answer can be changed until then. */
  closesAt: string;
  /** `chosen`: this venue; `closed`: decided for another one, or called off. */
  state: 'open' | 'chosen' | 'closed';
  answer: VenueAnswer | null;
}

export interface VenueAskRow {
  id: string;
  name: string;
  email: string;
  locale: string;
  /** False when the email could not be sent. */
  emailed: boolean;
  openedAt: string | null;
  answeredAt: string | null;
  answer: (Omit<VenueAnswer, 'courses'> & { courses: Course[] }) | null;
  /** How many of the members with needs find something in every course; null without a menu. */
  suits: number | null;
}
export interface VenueRequestRow {
  id: string;
  activityId: string | null;
  title: string;
  startAt: string;
  people: number;
  budget: VenueMoney | null;
  wishes: string;
  withNeeds: boolean;
  state: 'open' | 'chosen' | 'closed';
  chosenAskId: string | null;
  closesAt: string;
  /** Members with needs at the table, from what they share with the organizers. */
  withNeedsCount: number;
  asks: VenueAskRow[];
}

// --- Badges, wristbands and tags (docs/plans/well-prepared.md, section 6) ---

export const tagKinds = ['badge', 'wristband', 'luggage'] as const;
export type TagKind = (typeof tagKinds)[number];

/** Worn by the person: these count in a roll call. A bag on the bus says nothing about its owner. */
export const isWorn = (kind: TagKind) => kind !== 'luggage';

/** A tag's code works until a week after the trip's last day, whose midnight start is `endDate`. */
export const tagsEnd = (endDate: Date): Date => new Date(endDate.getTime() + 8 * 24 * 3_600_000);

export const tagTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);
/** The code in what a camera read: a tag's address, with or without a language in it. */
export function tagTokenOf(scanned: string): string | null {
  const m = /(?:^|\/t\/)([A-Za-z0-9_-]{22})\/?$/.exec(scanned.trim());
  return m ? m[1]! : null;
}

export const saveTagPhoneInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Who to call when a tag is found. */
  phone: z
    .string()
    .trim()
    .min(5)
    .max(32)
    .regex(/^[+0-9 ()\-./]*$/, 'Use digits, spaces and + ( ) - only'),
});
export const makeTagsInputSchema = z.strictObject({
  tripId: objectIdSchema,
  kind: z.enum(tagKinds),
  memberIds: z.array(objectIdSchema).min(1).max(500),
});
export const tagIdInputSchema = z.strictObject({ tagId: objectIdSchema });
export const tripTagsInputSchema = z.strictObject({ tripId: objectIdSchema });
export const foundTagInputSchema = z.strictObject({ token: tagTokenSchema });

export interface TripTag {
  id: string;
  memberId: string;
  kind: TagKind;
  /** For the printed code: it opens a page with a call button, nothing else. */
  token: string;
}
export interface TripTags {
  phone: string | null;
  tags: TripTag[];
}
/** All that a stranger sees who scans a tag. */
export interface FoundTag {
  worn: boolean;
  phone: string;
}

// --- Roll call ---------------------------------------------------------------

export const startRollCallInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** The step it is for: who sits it out is not expected. */
  activityId: objectIdSchema.optional(),
});
export const rollCallInputSchema = z.strictObject({ tripId: objectIdSchema });
export const rollCallIdInputSchema = z.strictObject({ rollCallId: objectIdSchema });
export const rollCallTickInputSchema = z.strictObject({
  rollCallId: objectIdSchema,
  memberId: objectIdSchema,
  /** False takes a tick back. */
  here: z.boolean(),
  /** When the helper did it, on their phone: ticks made without signal arrive later. */
  at: z.iso.datetime({ offset: true }),
});
export type RollCallTickInput = z.infer<typeof rollCallTickInputSchema>;

export interface RollCallPerson {
  memberId: string;
  name: string;
  /** When they were ticked off; null while missing. */
  at: string | null;
  /** The helper's first name. */
  by: string | null;
}
export interface RollCallState {
  id: string;
  activityId: string | null;
  startedAt: string;
  startedBy: string;
  endedAt: string | null;
  expected: RollCallPerson[];
  /** They sit the step out, or did not sign up for it; a tick still counts them as here. */
  notExpected: RollCallPerson[];
}
export interface RollCallView {
  current: RollCallState | null;
  /** The last finished one of each day, the newest first. */
  past: RollCallState[];
  /** The beginning of the code's SHA-256 → whose it is, so that a phone knows a code without signal. */
  codes: Record<string, string>;
}
/** How much of a code's hash the phones get: enough to tell a trip's codes apart. */
export const TAG_HASH_LENGTH = 16;

// --- The trip book (docs/plans/well-prepared.md, section 7) --------------------

export const MAX_DAY_LINE = 160;
export const myDayLinesInputSchema = z.strictObject({ tripId: objectIdSchema });
export const tripBookInputSchema = z.strictObject({ tripId: objectIdSchema });
export const saveDayLineInputSchema = z.strictObject({
  tripId: objectIdSchema,
  day: z.iso.date(),
  text: z.string().trim().min(1).max(MAX_DAY_LINE),
  /** Their first name stands under it; otherwise nobody learns whose it is, organizers included. */
  named: z.boolean(),
});
export type SaveDayLineInput = z.input<typeof saveDayLineInputSchema>;
export const dayLineIdInputSchema = z.strictObject({ lineId: objectIdSchema });
export const heartPhotoInputSchema = z.strictObject({ photoId: objectIdSchema, on: z.boolean() });
/** For whoever is in a photo: it stays out of the book for as long as they want it to. */
export const keepPhotoOutInputSchema = z.strictObject({
  photoId: objectIdSchema,
  out: z.boolean(),
});
/** The organizers' choice of what the book shows. */
export const leaveOutOfBookInputSchema = z.union([
  z.strictObject({ photoId: objectIdSchema, out: z.boolean() }),
  z.strictObject({ lineId: objectIdSchema, out: z.boolean() }),
]);

export interface DayLine {
  id: string;
  day: string;
  question: BookQuestion;
  text: string;
  named: boolean;
}
export interface BookLine {
  id: string;
  question: BookQuestion;
  text: string;
  /** First name, if the writer wants it there. */
  name: string | null;
  mine: boolean;
  /** The organizers left it out: only they and its writer still get it. */
  out: boolean;
}
export interface BookPhoto {
  id: string;
  hearts: number;
  caption: string | null;
  width: number | null;
  height: number | null;
}
export interface BookDay {
  date: string;
  question: BookQuestion;
  lines: BookLine[];
  photos: BookPhoto[];
}
/** Why a photo is not in the book. A member only learns of the ones they asked for. */
export interface PhotoOut {
  photoId: string;
  day: string | null;
  /** `member`: somebody asked for it; organizers cannot put it back. */
  by: 'me' | 'member' | 'organizers';
}
export interface TripBook {
  opensAt: string;
  /** Before it opens, a day holds nothing but the member's own line. */
  open: boolean;
  days: BookDay[];
  photosOut: PhotoOut[];
}
