import { z } from 'zod';
import { productionLocales } from '../i18n/locales';
import { scenePlates } from '../weather/scenes';
import { objectIdSchema } from './ids';

/**
 * The day's companions (docs/plans/day-companions.md): the meal check, shared
 * packing items, the safety check, passport stamps and postcards. Inputs of
 * their Cloud functions; the server validates every one with these.
 */

// --- Meal check (I17) --------------------------------------------------------

/** How long after a meal its check stays open, in days. */
export const MEAL_CHECK_DAYS = 3;

export const checkMealInputSchema = z.strictObject({
  tripId: objectIdSchema,
  activityId: objectIdSchema,
  ok: z.boolean(),
  /** What went wrong, in the member's words. Health data: organizers only. */
  note: z.string().trim().max(300).optional(),
});
export type CheckMealInput = z.input<typeof checkMealInputSchema>;

/** Whether a meal's check is open: from its start until `MEAL_CHECK_DAYS` after it ends. */
export function mealCheckOpen(
  meal: { startAt: string | Date; endAt?: string | Date | null; status?: string },
  now: Date = new Date(),
): boolean {
  if (meal.status === 'cancelled') return false;
  const start = new Date(meal.startAt).getTime();
  const end = new Date(meal.endAt ?? meal.startAt).getTime();
  return now.getTime() >= start && now.getTime() <= end + MEAL_CHECK_DAYS * 86_400_000;
}

// --- Shared packing items (I2) -------------------------------------------------

/** At most this many shared items per trip. */
export const MAX_PACKING_ITEMS = 60;

export const savePackingItemInputSchema = z.strictObject({
  tripId: objectIdSchema,
  itemId: objectIdSchema.optional(),
  /** "A speaker", "The first-aid kit", "The kubb set". */
  title: z.string().trim().min(1).max(80),
});
export type SavePackingItemInput = z.input<typeof savePackingItemInputSchema>;

export const packingItemIdInputSchema = z.strictObject({ itemId: objectIdSchema });

export const claimPackingItemInputSchema = z.strictObject({
  itemId: objectIdSchema,
  /** True to bring it, false to give it back. */
  claim: z.boolean(),
});

// --- Safety check (I21) ----------------------------------------------------------

export const safetyAnswers = ['safe', 'help'] as const;
export type SafetyAnswer = (typeof safetyAnswers)[number];

export const startSafetyCheckInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** What happened, in a line: "Fire near the hotel". */
  message: z.string().trim().max(200).optional(),
});

export const safetyCheckIdInputSchema = z.strictObject({ checkId: objectIdSchema });

export const answerSafetyCheckInputSchema = z.strictObject({
  checkId: objectIdSchema,
  answer: z.enum(safetyAnswers),
  /** With *I need help*: where the member is, if they allow it. */
  location: z
    .strictObject({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().nonnegative().max(100_000).optional(),
    })
    .optional(),
});
export type AnswerSafetyCheckInput = z.input<typeof answerSafetyCheckInputSchema>;

// --- Plan checker (I6) ---------------------------------------------------------------

export const tripHolidaysInputSchema = z.strictObject({ tripId: objectIdSchema });

/** A public holiday at the destination, from Nager.Date. */
export interface TripHoliday {
  /** `YYYY-MM-DD`, the destination's own date. */
  date: string;
  /** In the destination's language. */
  localName: string;
  /** In English. */
  name: string;
}

/** Dismissed findings stay dismissed for every organizer until the step changes; at most this many. */
export const MAX_DISMISSED_CHECKS = 300;

export const dismissPlanCheckInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** The finding's key: its kind, its step and the step's last change. */
  key: z
    .string()
    .regex(/^[A-Za-z]+(:[A-Za-z0-9._-]+){0,4}$/)
    .max(120),
});

// --- Trip passport (I24) -----------------------------------------------------------

/** How a stamp was earned: "I was here", "I'm here" on the compass, or a completed to-do of the step. */
export const stampSources = ['here', 'compass', 'todo'] as const;
export type StampSource = (typeof stampSources)[number];

/** A step can be stamped from this long before it starts… */
export const STAMP_BEFORE_MS = 30 * 60_000;
/** …until this long after it ends. */
export const STAMP_AFTER_MS = 2 * 3_600_000;

/** A stamp asked for without signal waits in the outbox; the moment it was asked counts for this long. */
export const STAMP_QUEUE_MS = 48 * 3_600_000;

export const stampPassportInputSchema = z.strictObject({
  tripId: objectIdSchema,
  activityId: objectIdSchema,
  source: z.enum(stampSources),
  /**
   * When the member tapped, on their phone: a stamp asked for without signal
   * goes out later (docs/plans/offline.md, step 6). Taken only within the last
   * 48 hours and not ahead of the server's clock.
   */
  at: z.iso.datetime({ offset: true }).optional(),
});

/** The moment a stamp counts at: the member's, when believable, else the server's. */
export function stampMoment(at: string | undefined, now: Date): Date {
  if (!at) return now;
  const t = Date.parse(at);
  const ok = t <= now.getTime() + 5 * 60_000 && t >= now.getTime() - STAMP_QUEUE_MS;
  return ok ? new Date(Math.min(t, now.getTime())) : now;
}

/** Whether "I was here" can stamp a step now: from 30 minutes before it until 2 hours after it ends. */
export function stampOpen(
  step: { startAt: string | Date; endAt?: string | Date | null; allDay?: boolean },
  now: Date = new Date(),
): boolean {
  const start = new Date(step.startAt).getTime();
  const end = step.endAt
    ? new Date(step.endAt).getTime()
    : start + (step.allDay ? 24 * 3_600_000 : 3_600_000);
  return now.getTime() >= start - STAMP_BEFORE_MS && now.getTime() <= end + STAMP_AFTER_MS;
}

// --- Painted postcards (I28) ---------------------------------------------------------

/** A postcard's link works this many days, unless the member keeps it. */
export const POSTCARD_DAYS = 30;
/** At most this many postcards per member and day, and fewer of them by email. */
export const MAX_POSTCARDS_PER_DAY = 20;
export const MAX_POSTCARD_EMAILS_PER_DAY = 10;

export const postcardTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid link');

export const createPostcardInputSchema = z.strictObject({
  tripId: objectIdSchema,
  activityId: objectIdSchema,
  message: z.string().trim().min(1).max(280),
  /** The painted plate the member saw for the step's weather. */
  plate: z.enum(scenePlates).optional(),
  /** One of the member's own photos on the trip's photo wall. */
  photoId: objectIdSchema.optional(),
  /** Sent by email when given; never stored. */
  email: z.email().max(200).optional(),
  /** The recipient's language, for the email and the link. */
  locale: z.enum(productionLocales).optional(),
});
export type CreatePostcardInput = z.input<typeof createPostcardInputSchema>;

export const postcardByTokenInputSchema = z.strictObject({ token: postcardTokenSchema });
export const postcardIdInputSchema = z.strictObject({ postcardId: objectIdSchema });
export const keepPostcardInputSchema = z.strictObject({
  postcardId: objectIdSchema,
  keep: z.boolean(),
});

/** What the recipient sees: the card and nothing else of the trip. */
export interface PostcardView {
  senderName: string;
  message: string;
  art: string;
  city: string;
  place: string | null;
  /** `YYYY-MM-DD`, when it was sent, in the trip's time zone. */
  date: string;
  themeId: string;
  plateUrl: string | null;
  photoUrl: string | null;
  expiresAt: string | null;
}
