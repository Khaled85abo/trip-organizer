import { calendarDays, utcToZonedDate, zonedDateTimeToUtc } from './time';

/**
 * The trip book's rules (docs/plans/well-prepared.md, section 7), pure: when a
 * line can be written, when the book opens, what it asks each evening and
 * which photos it shows.
 */
export const LINE_FROM = '18:00';
export const MAX_BOOK_PHOTOS = 6;

/** One question an evening, the same for everyone, so that the answers read together. */
export const bookQuestions = ['best', 'laugh', 'surprise', 'taste', 'thanks'] as const;
export type BookQuestion = (typeof bookQuestions)[number];

interface BookTrip {
  startDate: Date;
  endDate: Date;
  timeZone: string;
}

/** The trip's calendar days, `YYYY-MM-DD`. */
export const bookDays = ({ startDate, endDate, timeZone }: BookTrip): string[] =>
  calendarDays(utcToZonedDate(startDate, timeZone), utcToZonedDate(endDate, timeZone));

export const questionOf = (dayIndex: number): BookQuestion =>
  bookQuestions[dayIndex % bookQuestions.length]!;

/** The last evening: from then on everybody reads the lines and sees the book. */
export const bookOpensAt = (trip: BookTrip): Date =>
  zonedDateTimeToUtc(utcToZonedDate(trip.endDate, trip.timeZone), LINE_FROM, trip.timeZone);

/** The day My Trip asks about: today, from six in the evening until midnight. */
export function lineDayNow(trip: BookTrip, now: Date): string | null {
  const today = utcToZonedDate(now, trip.timeZone);
  if (!bookDays(trip).includes(today)) return null;
  return now >= zonedDateTimeToUtc(today, LINE_FROM, trip.timeZone) ? today : null;
}

export interface BookCandidate {
  id: string;
  /** ISO */
  takenAt: string;
  hearts: number;
}

/**
 * A day's photos for the book, in the order they were taken: those with the
 * most hearts, and where there are too few, others from across the day.
 */
export function pickForBook<T extends BookCandidate>(photos: T[], max = MAX_BOOK_PHOTOS): T[] {
  const byTime = (a: T, b: T) => a.takenAt.localeCompare(b.takenAt) || a.id.localeCompare(b.id);
  const loved = photos
    .filter((p) => p.hearts > 0)
    .sort((a, b) => b.hearts - a.hearts || byTime(a, b))
    .slice(0, max);
  const rest = photos.filter((p) => p.hearts <= 0).sort(byTime);
  const room = Math.min(max - loved.length, rest.length);
  const spread = Array.from(
    { length: room },
    (_, i) => rest[Math.floor(((i + 0.5) * rest.length) / room)]!,
  );
  return [...loved, ...spread].sort(byTime);
}
