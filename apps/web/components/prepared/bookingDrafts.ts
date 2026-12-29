import {
  daysBetween,
  pickText,
  stepKind,
  utcToZonedDate,
  utcToZonedTime,
  zonedDateTimeToUtc,
  type StepKindId,
} from '@trip-organizer/shared';
import { newDraftFromKind, type Draft } from '@/components/plan/ActivityEditor';
import type { Booking, BookingKind, Moment } from '@/lib/bookings/types';
import type { TimelineActivity } from '@/lib/parse/timeline';

/** A booking as a step of the plan (docs/plans/well-prepared.md, section 5). */
export const isLeg = (kind: BookingKind) =>
  ['flight', 'train', 'bus', 'ferry', 'car', 'taxi'].includes(kind);

/** The step from the gallery a booking starts from: its module, look and usual time. */
export function stepOf(booking: Booking, timeZone: string): StepKindId {
  const hour = Number(wall(booking.start, timeZone).time?.slice(0, 2) ?? 12);
  const kinds: Record<BookingKind, StepKindId> = {
    flight: 'flight',
    train: 'train',
    bus: 'bus',
    ferry: 'ferry',
    car: 'rentalCar',
    taxi: 'taxi',
    checkIn: 'hotel',
    checkOut: 'checkOut',
    meal: hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : 'dinner',
    event: 'tickets',
    other: 'custom',
  };
  return kinds[booking.kind];
}

/** The day and time in the trip's zone. Without a zone in the file, the time counts as the trip's own. */
export function wall(moment: Moment, timeZone: string): { date: string; time: string | null } {
  if (!moment.instant) return { date: moment.date, time: moment.time };
  const at = new Date(moment.instant);
  return { date: utcToZonedDate(at, timeZone), time: utcToZonedTime(at, timeZone) };
}

export function draftOf(
  booking: Booking,
  timeZone: string,
  words: {
    title: string;
    /** Shown to everyone on the trip, or null. */
    reference: string | null;
    /** Lines for the description: a phone number, a reference with no field of its own. */
    note: string;
  },
): Draft {
  const start = wall(booking.start, timeZone);
  const end = booking.end ? wall(booking.end, timeZone) : null;
  const leg = isLeg(booking.kind);
  const draft = newDraftFromKind(
    stepKind(stepOf(booking, timeZone))!,
    start.date,
    words.title.slice(0, 200),
  );
  const days = end?.time ? daysBetween(start.date, end.date) : 0;
  // A check-in has its usual hour; anything else without a time is for the day.
  const usual =
    booking.kind === 'checkIn' || booking.kind === 'checkOut' || booking.kind === 'meal';
  return {
    ...draft,
    startTime: start.time ?? draft.startTime,
    endTime: start.time && end?.time && days >= 0 ? end.time : '',
    endDays: Math.max(0, days),
    allDay: !start.time && !usual,
    description: words.note,
    // Tickets are bought already: nobody has to choose anything by a deadline.
    ...(leg
      ? {}
      : {
          locationName: booking.place?.name ?? '',
          address: booking.place?.address ?? '',
          geo: booking.place?.geo,
        }),
    config: {
      ...draft.config,
      ...(leg
        ? {
            operator: booking.operator?.slice(0, 80),
            vehicle: booking.vehicle?.slice(0, 40),
            from: booking.from ?? undefined,
            to: booking.to ?? undefined,
            bookingRef: words.reference ?? undefined,
          }
        : {}),
      ...(booking.kind === 'meal' && (booking.place || booking.title)
        ? {
            restaurant: {
              name: booking.place?.name ?? booking.title!,
              ...(booking.phone ? { phone: booking.phone } : {}),
            },
          }
        : {}),
      ...(booking.kind === 'event' && words.reference ? { groupTicketCode: words.reference } : {}),
      ...(booking.kind === 'event' && booking.place ? { venue: booking.place.name } : {}),
    },
  };
}

const MINUTES = 60_000;

/** The step that seems to be the same thing: the same kind at (nearly) the same time. */
export function alreadyPlanned(
  booking: Booking,
  activities: TimelineActivity[],
  timeZone: string,
  title: string,
): TimelineActivity | null {
  const { date, time } = wall(booking.start, timeZone);
  const type = stepKind(stepOf(booking, timeZone))!.type;
  const at = time ? zonedDateTimeToUtc(date, time, timeZone).getTime() : null;
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return (
    activities.find((a) => {
      if (a.status === 'cancelled') return false;
      const day = utcToZonedDate(new Date(a.startAt), timeZone) === date;
      const near = (minutes: number) =>
        at !== null && !a.allDay && Math.abs(Date.parse(a.startAt) - at) <= minutes * MINUTES;
      if (isLeg(booking.kind)) return a.type === 'transport' && near(20);
      if (booking.kind === 'meal') return a.type === 'meal' && near(45);
      if (booking.kind === 'checkIn' || booking.kind === 'checkOut')
        return a.type === 'custom' && a.art === 'hotel' && day && (near(240) || at === null);
      const named = same(a.title.default, title) || same(pickText(a.title, 'en'), title);
      return (a.type === type && near(20)) || (named && day);
    }) ?? null
  );
}
