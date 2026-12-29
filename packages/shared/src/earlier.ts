import { z } from 'zod';
import type { Language } from './i18n/locales';
import type { Course, MealKind } from './modules/configs';
import type { PartnerType } from './partners';
import type { TranslatableText } from './schemas/common';
import { distanceMeters, type GeoPoint } from './schemas/geo';
import { objectIdSchema } from './schemas/ids';

/**
 * What organizers can carry over from the trips they organized before
 * (docs/plans/close-at-hand.md, section 6): the partners, their menus and the
 * notes for next time. No member's data is among it.
 */

export const earlierInputSchema = z.strictObject({ tripId: objectIdSchema });

export const MAX_STEP_NOTE = 500;
export const saveStepNoteInputSchema = z.strictObject({
  activityId: objectIdSchema,
  /** Empty takes the note away. */
  text: z.string().trim().max(MAX_STEP_NOTE),
});

/** A partner of an earlier trip, as it was last known. */
export interface EarlierPartner {
  partnerId: string;
  name: string;
  type: PartnerType;
  contact: { name?: string; email?: string; phone?: string };
  locale: Language;
  /** In how many of the organizer's trips it took part. */
  trips: number;
  lastAt: string;
  /** What it was there for the last time; null when it had no step. */
  lastFor: TranslatableText | null;
}

/** The last menu of one restaurant. */
export interface EarlierMenu {
  activityId: string;
  /** Whose it was: the restaurant, or else the place or the meal itself. */
  name: string;
  at: string;
  trip: TranslatableText;
  mealKind: MealKind;
  courses: Course[];
}

export interface PlaceRef {
  name?: string;
  geo?: GeoPoint;
}

export interface StepNote {
  activityId: string;
  text: string;
  /** When the step was: the note is about that day. */
  at: string;
  title: TranslatableText;
  /** Null for a note written in this trip. */
  trip: TranslatableText | null;
  place: PlaceRef;
}

/** Spelling that says nothing: capitals, accents, punctuation, spaces. */
export function plainName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** A place's own size: two pins on the same hotel. */
const SAME_SPOT_M = 150;
/** The same name further apart is another branch of it. */
const SAME_NAME_M = 2000;

export function samePlace(a: PlaceRef, b: PlaceRef): boolean {
  const named = Boolean(a.name && b.name) && plainName(a.name!) === plainName(b.name!);
  if (a.geo && b.geo) {
    const apart = distanceMeters(a.geo, b.geo);
    return apart <= SAME_SPOT_M || (named && apart <= SAME_NAME_M);
  }
  return named && plainName(a.name!) !== '';
}

/** Where a step is: its place, or where a ride leaves from. */
export function placeOfStep(step: {
  type: string;
  location?: { name?: string; geo?: GeoPoint } | null;
  config?: unknown;
}): PlaceRef {
  const from = (step.type === 'transport' ? step.config : null) as {
    from?: { name?: string; geo?: GeoPoint };
  } | null;
  const place = step.location?.name || step.location?.geo ? step.location : from?.from;
  return {
    ...(place?.name ? { name: place.name } : {}),
    ...(place?.geo ? { geo: place.geo } : {}),
  };
}

/** The notes about the place of a step, the latest first; never the step's own. */
export function notesForPlace(
  notes: StepNote[],
  place: PlaceRef,
  activityId?: string,
  startAt?: string,
): StepNote[] {
  if (!place.name && !place.geo) return [];
  return notes
    .filter(
      (note) =>
        note.activityId !== activityId &&
        (!startAt || note.at < startAt) &&
        samePlace(note.place, place),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}
