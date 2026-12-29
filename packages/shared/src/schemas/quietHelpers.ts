import { z } from 'zod';
import { utcToZonedDate } from '../time';
import { objectIdSchema } from './ids';

/**
 * The quiet helpers (docs/plans/quiet-helpers.md): sitting a step out, how
 * the group is holding up, the trip's questions and the advent calendar.
 * Inputs of their Cloud functions; the server validates every one with these.
 */

// --- Not today (I20) -----------------------------------------------------------

export const skipStepInputSchema = z.strictObject({
  tripId: objectIdSchema,
  activityId: objectIdSchema,
  /** True: sit it out. False: coming after all. */
  skip: z.boolean(),
  /** This step and everything the member still has that day. */
  restOfDay: z.boolean().default(false),
  /** Why, in the member's words. May reveal health: organizers only, on the dashboard. */
  reason: z.string().trim().max(200).optional(),
});
export type SkipStepInput = z.input<typeof skipStepInputSchema>;

const DEFAULT_STEP_MS = 3_600_000;

/** Whether a step can still be sat out (or joined again): planned and not over. */
export function canSitOut(
  step: { startAt: string | Date; endAt?: string | Date | null; status?: string },
  now: Date = new Date(),
): boolean {
  if (step.status === 'cancelled') return false;
  const end = step.endAt
    ? new Date(step.endAt).getTime()
    : new Date(step.startAt).getTime() + DEFAULT_STEP_MS;
  return end > now.getTime();
}

// --- How are you holding up? (I20) ---------------------------------------------

/** From best to worst. Three faces, no numbers: it is a question, not a score. */
export const moods = ['good', 'tired', 'rough'] as const;
export type Mood = (typeof moods)[number];

/** The question closes by itself after this many hours: tomorrow is another day. */
export const MOOD_OPEN_HOURS = 14;
/** Fewer answers than this and organizers see no counts: two faces would say whose they are (D3). */
export const MOOD_MIN_ANSWERS = 3;

export const moodTripInputSchema = z.strictObject({ tripId: objectIdSchema });

export const answerMoodInputSchema = z.strictObject({
  askId: objectIdSchema,
  mood: z.enum(moods),
  /** "I'd like to talk": tells the organizers who, never which face. */
  talk: z.boolean().default(false),
});
export type AnswerMoodInput = z.input<typeof answerMoodInputSchema>;

// --- Answer once (I8) ------------------------------------------------------------

/** At most this many questions per trip. */
export const MAX_TRIP_QUESTIONS = 200;

export const saveTripQuestionInputSchema = z.strictObject({
  tripId: objectIdSchema,
  questionId: objectIdSchema.optional(),
  question: z.string().trim().min(3).max(200),
  answer: z.string().trim().min(1).max(1000),
  /** The step it is about, if any. */
  activityId: objectIdSchema.nullable().optional(),
});
export type SaveTripQuestionInput = z.input<typeof saveTripQuestionInputSchema>;

export const tripQuestionIdInputSchema = z.strictObject({ questionId: objectIdSchema });

// --- The advent calendar (I1) ----------------------------------------------------

/** How many doors a trip may have, one for each of its last days before departure. */
export const doorCounts = [7, 10, 14] as const;

export const doorKinds = ['note', 'member'] as const;
export type DoorKind = (typeof doorKinds)[number];

export const tripDoorsInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Organizers only: every door, also those whose day has not come. */
  edit: z.boolean().optional(),
});

/** Calendar days from today until the trip's first day, on the trip's own clock. */
export function daysLeftUntil(startDate: Date, timeZone: string, now: Date): number {
  const day = (at: Date) => Date.parse(`${utcToZonedDate(at, timeZone)}T00:00:00Z`);
  return Math.round((day(startDate) - day(now)) / 86_400_000);
}

/** What stands behind a door, as `tripDoors` tells it. */
export interface TripDoorView {
  daysLeft: number;
  kind: DoorKind;
  text: string | null;
  member: { id: string; name: string } | null;
}

export const saveTripDoorInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Days before departure: 1 is the day before, 0 the morning of departure. */
  daysLeft: z.number().int().min(0).max(14),
  /** What the organizer put behind it; null empties the door. */
  content: z
    .discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('note'), text: z.string().trim().min(1).max(280) }),
      z.strictObject({
        kind: z.literal('member'),
        memberId: objectIdSchema,
        text: z.string().trim().max(140).optional(),
      }),
    ])
    .nullable(),
});
export type SaveTripDoorInput = z.input<typeof saveTripDoorInputSchema>;
