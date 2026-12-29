import { z } from 'zod';
import type { Language } from '../i18n/locales';
import { utcToZonedDate, zonedDateToUtc } from '../time';
import type { PlaceWeather } from '../weather/moment';
import type { TranslatableText } from './common';
import { distanceMeters, geoPointSchema, type GeoPoint } from './geo';
import { objectIdSchema } from './ids';

/**
 * The shared moments (docs/plans/shared-moments.md): stories of places, the
 * group's map, big screens, phones in sync and the time capsule. Inputs of
 * their Cloud functions, and the rules the server and the web both follow.
 */

// --- Place stories (I27) -----------------------------------------------------------

/** How far from a step's place an article may be to be suggested. */
export const STORY_RADIUS_M = 500;
/** A step moved further than this from its story's place no longer shows it. */
const STORY_KEEPS_M = 2_000;

export const wikidataIdSchema = z.string().regex(/^Q[1-9]\d{0,11}$/);

export const placeStoryOptionsInputSchema = z.strictObject({
  activityId: objectIdSchema,
  /** The organizer's language: titles come in it where there is an article. */
  language: z.string().min(2).max(5),
  /**
   * Search by name instead: many famous places have no position in Wikipedia's
   * index. Only what the organizer types is sent, never the step's own name.
   */
  query: z.string().trim().min(2).max(80).optional(),
});

/** An article about a place near the step, for the organizer to pick. */
export interface PlaceStoryOption {
  wikidataId: string;
  title: string;
  description: string | null;
  /** From the step's place, in metres; null when either position is unknown. */
  distance: number | null;
}

export const savePlaceStoryInputSchema = z
  .strictObject({
    activityId: objectIdSchema,
    /** The picked article; null for the organizers' own words alone. */
    wikidataId: wikidataIdSchema.nullable(),
    /** A line of the organizers' own. */
    note: z.string().trim().max(600).optional(),
    /** Ask Wikipedia again for the same article: it was busy, or has changed. */
    refresh: z.boolean().optional(),
  })
  .refine((s) => s.wikidataId !== null || Boolean(s.note), {
    message: 'Pick an article or write something',
    path: ['note'],
  });
export type SavePlaceStoryInput = z.input<typeof savePlaceStoryInputSchema>;

export const activityIdInputSchema = z.strictObject({ activityId: objectIdSchema });

export interface StoryText {
  title: string;
  text: string;
  /** The article, for reading on and for the credit its licence asks for. */
  url: string;
}
export type StoryTexts = Partial<Record<Language, StoryText>>;

/** Who made the picture and under which free licence. */
export interface StoryCredit {
  author: string | null;
  license: string;
  licenseUrl: string | null;
  url: string;
}

/** When a place was built: a year (negative: BC), or the decade it is known to. */
export interface BuiltYear {
  year: number;
  decade: boolean;
}

/** The text in the reader's language, else English, else any, and which one it is. */
export function storyTextFor(
  texts: StoryTexts,
  language: string,
): { language: Language; text: StoryText } | null {
  const order = [language, 'en', ...Object.keys(texts)] as Language[];
  const found = order.find((l) => texts[l]);
  return found ? { language: found, text: texts[found]! } : null;
}

/** Whether a story still belongs to its step: steps move, and stories must not follow. */
export function storyFits(
  story: GeoPoint | null | undefined,
  step: GeoPoint | null | undefined,
): boolean {
  if (!story) return true;
  return Boolean(step) && distanceMeters(story, step!) <= STORY_KEEPS_M;
}

// --- Our map (I26) -----------------------------------------------------------------

/** Places one member may put on the group's map, and all of them together. */
export const MAX_PINS_PER_MEMBER = 30;
export const MAX_PINS_PER_TRIP = 500;

export const addMapPinInputSchema = z.strictObject({
  tripId: objectIdSchema,
  geo: geoPointSchema,
  /** What is good here: *Best cardamom bun*. */
  text: z.string().trim().min(1).max(140),
  /** A photo, which also goes on the photo wall under its rules (D4). */
  uploadId: objectIdSchema.optional(),
});
export type AddMapPinInput = z.input<typeof addMapPinInputSchema>;

export const mapPinIdInputSchema = z.strictObject({ pinId: objectIdSchema });

// --- Keep my meal for later (I32) ----------------------------------------------------

export const keepMealInputSchema = z.strictObject({
  activityId: objectIdSchema,
  keep: z.boolean(),
});

/** Until the meal starts: after that the kitchen has served. */
export function canKeepMeal(
  meal: { startAt: string | Date; status?: string },
  now: Date = new Date(),
): boolean {
  return meal.status !== 'cancelled' && new Date(meal.startAt) > now;
}

// --- Big-screen links (I13) ------------------------------------------------------------

/** What a TV or a projector shows: the day, or the trip's photos. */
export const bigScreenModes = ['day', 'photos'] as const;
export type BigScreenMode = (typeof bigScreenModes)[number];

export const MAX_BIG_SCREENS = 5;
/** How long the number that connects a TV can be typed in. */
export const BIG_SCREEN_CODE_MINUTES = 15;
export const MAX_SCREEN_PHOTOS = 100;

/** A screen goes dark a day after the trip's last day, whose midnight start is `endDate`. */
export const bigScreenEnds = (endDate: Date): Date =>
  new Date(endDate.getTime() + 2 * 24 * 3_600_000);

const screenName = z.string().trim().min(1).max(40);
export const createBigScreenInputSchema = z.strictObject({
  tripId: objectIdSchema,
  /** Where it stands, for the organizers: *Hotel lobby*. */
  name: screenName,
  mode: z.enum(bigScreenModes).default('day'),
});
export const bigScreenIdInputSchema = z.strictObject({ screenId: objectIdSchema });
export const updateBigScreenInputSchema = z
  .strictObject({
    screenId: objectIdSchema,
    name: screenName.optional(),
    mode: z.enum(bigScreenModes).optional(),
  })
  .refine((v) => v.name !== undefined || v.mode !== undefined, 'Nothing to change');

export const bigScreenTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const bigScreenViewInputSchema = z.strictObject({ token: bigScreenTokenSchema });
/** The number as a TV's remote types it: spaces and the digits of any of our languages. */
export const openBigScreenInputSchema = z.strictObject({
  code: z
    .string()
    .max(20)
    .transform((v) =>
      v
        .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/[\s-]/g, ''),
    )
    .pipe(z.string().regex(/^[0-9]{8}$/)),
});

export interface BigScreenStep {
  id: string;
  title: TranslatableText;
  art: string;
  startAt: string;
  endAt: string | null;
  allDay: boolean;
  place: string | null;
  /** Minutes late, when an organizer or a partner said so. */
  delayMinutes: number | null;
}

/** All a screen gets: no names, no needs, no chat, no captions (D7). */
export interface BigScreenView {
  mode: BigScreenMode;
  trip: {
    title: TranslatableText;
    emoji: string | null;
    themeId: string;
    timeZone: string;
    startDate: string;
    endDate: string;
  };
  /** The server's clock: a TV's own is often wrong. */
  now: string;
  /** Today, and the next day that has steps. Only in `day`. */
  days: { date: string; steps: BigScreenStep[] }[];
  /** Newest first, never a hidden one. Only in `photos`. */
  photos: { id: string; url: string }[];
}

/** The weather scene behind the day, asked for less often. */
export interface BigScreenScene {
  timeZone: string;
  today: string;
  weather: PlaceWeather | null;
  plates: { slot: string; url: string }[];
  coverUrl: string | null;
}

// --- Phones in sync (I25) ----------------------------------------------------------------

/** What every phone with the trip open does together. */
export const syncMomentKinds = ['light', 'wave', 'countdown', 'toast'] as const;
export type SyncMomentKind = (typeof syncMomentKinds)[number];

/** From the organizer's tap until it starts: time for every phone to hear of it. */
export const SYNC_LEAD_MS = 5_000;
/** At most one start in this time. */
export const SYNC_REST_MS = 15_000;
/** How many seconds each kind lasts. */
export const SYNC_SECONDS: Record<SyncMomentKind, number> = {
  light: 30,
  wave: 24,
  countdown: 18,
  toast: 20,
};
/** The countdown counts from here; what is left of its time is for cheering. */
export const SYNC_COUNT_FROM = 10;

export const startSyncMomentInputSchema = z.strictObject({
  tripId: objectIdSchema,
  kind: z.enum(syncMomentKinds),
  /** A few words on every screen: *Happy birthday, Omar!* */
  text: z.string().trim().max(80).optional(),
});
export type StartSyncMomentInput = z.input<typeof startSyncMomentInputSchema>;
export const syncMomentTripInputSchema = z.strictObject({ tripId: objectIdSchema });

export interface SyncMoment {
  /** Changes with every start, so a phone that closed one still shows the next. */
  id: string;
  kind: SyncMomentKind;
  text: string | null;
  /** By the server's clock. */
  startAt: string;
  endsAt: string;
}

/** The moment there is, and the server's clock for measuring how far off the phone's is. */
export interface SyncMomentAnswer {
  now: string;
  moment: SyncMoment | null;
}

// --- The time capsule and the anniversary (I30) --------------------------------------------

/** One note to oneself and one to the group. */
export const capsuleAudiences = ['me', 'group'] as const;
export type CapsuleAudience = (typeof capsuleAudiences)[number];

export const MAX_CAPSULE_TEXT = 600;

export const capsuleTripInputSchema = z.strictObject({ tripId: objectIdSchema });
export const saveCapsuleNoteInputSchema = z.strictObject({
  tripId: objectIdSchema,
  audience: z.enum(capsuleAudiences),
  text: z.string().trim().min(1).max(MAX_CAPSULE_TEXT),
});
export type SaveCapsuleNoteInput = z.input<typeof saveCapsuleNoteInputSchema>;
export const capsuleNoteIdInputSchema = z.strictObject({ noteId: objectIdSchema });

const DAY_MS = 24 * 3_600_000;

export interface CapsuleTimes {
  /** The first evening: notes can be written from now on. */
  from: Date;
  /** The trip is over: what is in the capsule can no longer be changed. */
  sealedAt: Date;
  /** A week later: nothing more goes in. */
  until: Date;
  /** A year after the last day: it opens for everyone at once. */
  opensAt: Date;
}

/** `startDate` and `endDate` are midnight at the start of the trip's first and last day. */
export function capsuleTimes(trip: {
  startDate: Date;
  endDate: Date;
  timeZone: string;
}): CapsuleTimes {
  const [year, month, day] = utcToZonedDate(trip.endDate, trip.timeZone).split('-').map(Number);
  // 29 February has its anniversary on 1 March.
  const next = new Date(Date.UTC(year! + 1, month! - 1, day!)).toISOString().slice(0, 10);
  return {
    from: new Date(trip.startDate.getTime() + 18 * 3_600_000),
    sealedAt: new Date(trip.endDate.getTime() + DAY_MS),
    until: new Date(trip.endDate.getTime() + 8 * DAY_MS),
    opensAt: zonedDateToUtc(next, trip.timeZone),
  };
}

/** `early` before the first evening, then `writing`, `sealed` and `open`. */
export type CapsulePhase = 'early' | 'writing' | 'sealed' | 'open';
export function capsulePhase(times: CapsuleTimes, now: Date = new Date()): CapsulePhase {
  if (now >= times.opensAt) return 'open';
  if (now >= times.until) return 'sealed';
  return now >= times.from ? 'writing' : 'early';
}

/** The same on a page that has been open for a while: the notes only come with the server's word. */
export function capsulePhaseNow(
  view: Pick<CapsuleView, 'phase' | 'from' | 'sealedAt' | 'until' | 'opensAt'>,
  now: Date,
): CapsulePhase {
  if (view.phase === 'open') return 'open';
  const phase = capsulePhase(
    {
      from: new Date(view.from),
      sealedAt: new Date(view.sealedAt),
      until: new Date(view.until),
      opensAt: new Date(view.opensAt),
    },
    now,
  );
  return phase === 'open' ? 'sealed' : phase;
}

/** For how many days after its anniversary a trip is brought back in Old trips. */
export const ANNIVERSARY_DAYS = 30;
/** The first anniversary, for a month (D10). */
export function isAnniversary(times: CapsuleTimes, now: Date = new Date()): boolean {
  return (
    now >= times.opensAt && now.getTime() < times.opensAt.getTime() + ANNIVERSARY_DAYS * DAY_MS
  );
}

export interface CapsuleNoteView {
  id: string;
  audience: CapsuleAudience;
  /** Null while it is sealed, for its author too. */
  text: string | null;
  /** Whether it can still be changed. */
  open: boolean;
}

export interface CapsuleView {
  phase: CapsulePhase;
  from: string;
  sealedAt: string;
  until: string;
  opensAt: string;
  /** The caller's own notes. */
  mine: CapsuleNoteView[];
  /** The notes to the group, once it is open. */
  group: { id: string; memberId: string; name: string; text: string }[];
}
