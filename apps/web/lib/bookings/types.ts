import type { GeoPoint } from '@trip-organizer/shared';

/**
 * Bookings read from the organizer's own files (docs/plans/well-prepared.md,
 * section 5). Everything here runs in the browser: a file is read where it is,
 * and only what the organizer adds to the plan is sent.
 */
export const bookingKinds = [
  'flight',
  'train',
  'bus',
  'ferry',
  'car',
  'taxi',
  'checkIn',
  'checkOut',
  'meal',
  'event',
  'other',
] as const;
export type BookingKind = (typeof bookingKinds)[number];

/** A day and a time as written down, and the exact moment when the zone was written too. */
export interface Moment {
  date: string;
  time: string | null;
  instant: string | null;
}

export interface BookingPlace {
  name: string;
  address?: string;
  geo?: GeoPoint;
}

export interface Booking {
  kind: BookingKind;
  /** What the file calls it; null where the app words it from the kind and the place. */
  title: string | null;
  start: Moment;
  end: Moment | null;
  from: BookingPlace | null;
  to: BookingPlace | null;
  place: BookingPlace | null;
  operator: string | null;
  vehicle: string | null;
  reference: string | null;
  phone: string | null;
  cancelled: boolean;
}

export function booking(kind: BookingKind, start: Moment, rest: Partial<Booking> = {}): Booking {
  return {
    kind,
    title: null,
    start,
    end: null,
    from: null,
    to: null,
    place: null,
    operator: null,
    vehicle: null,
    reference: null,
    phone: null,
    cancelled: false,
    ...rest,
  };
}

/** One line of text, without markup's line breaks and never longer than the step allows. */
export function oneLine(value: unknown, max = 120): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** `2027-06-18T08:15:00+02:00`, `2027-06-18T08:15`, `2027-06-18`; anything else is no time. */
export function momentOf(value: unknown): Moment | null {
  if (typeof value !== 'string') return null;
  const m =
    /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?\s*$/i.exec(
      value,
    );
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return null;
  if (!m[4]) return { date, time: null, instant: null };
  const time = `${m[4]}:${m[5]}`;
  const zone = m[6]?.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
  const at = zone ? Date.parse(`${date}T${time}:00${zone}`) : NaN;
  if (Number.isNaN(Date.parse(`${date}T${time}:00Z`))) return null;
  return { date, time, instant: Number.isNaN(at) ? null : new Date(at).toISOString() };
}
