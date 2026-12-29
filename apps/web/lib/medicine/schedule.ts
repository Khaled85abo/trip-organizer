import {
  calendarDays,
  utcToZonedDate,
  utcToZonedTime,
  zonedDateTimeToUtc,
} from '@trip-organizer/shared';
import { addDays } from '@/lib/day/brief';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';

/**
 * Medication that follows the clock (docs/plans/quiet-helpers.md, section 5):
 * when each reminder falls, worked out on the phone from the member's own
 * list, the trip's days and its meals. Pure; nothing here leaves the phone.
 */
export const medicineMeals = ['breakfast', 'lunch', 'dinner'] as const;
export type MedicineMeal = (typeof medicineMeals)[number];

export type MedicineTime =
  /** With a meal of the trip; at `time` there on days without that meal. */
  | { kind: 'meal'; meal: MedicineMeal; time: string }
  /** At a time at home, so the rhythm of 24 hours stays. */
  | { kind: 'home'; time: string }
  /** At a time where the trip is. */
  | { kind: 'there'; time: string };

export interface Medicine {
  id: string;
  name: string;
  when: MedicineTime;
}

export interface MedicineBox {
  /** The time zone at home, as the member set it. */
  home: string;
  items: Medicine[];
  /** Doses answered, by `doseId`. */
  done: Record<string, 'taken' | 'left'>;
}

export interface Dose {
  id: string;
  medicine: Medicine;
  at: Date;
  /** The trip's day it falls on. */
  day: string;
  /** The meal step it goes with, when the plan has one that day. */
  activityId: string | null;
}

export interface MealStep {
  activityId: string;
  day: string;
  meal: MedicineMeal;
  at: Date;
}

export const MAX_MEDICINES = 20;
export const DUE_MINUTES_BEFORE = 15;
const MINUTE = 60_000;
const LATEST_MS = 24 * 60 * MINUTE;
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

export const medicineKey = (userId: string, tripId: string) => `to_medicine:${userId}:${tripId}`;

/** The member's meals: those they take part in, one of each kind a day, the first. */
export function mealSteps(points: readonly Point[]): MealStep[] {
  const found = new Map<string, MealStep>();
  for (const { activity: a, day, joined } of points) {
    const meal = medicineMeals.find((m) => m === a.config.mealKind);
    if (a.type !== 'meal' || !meal || !joined || a.allDay || a.status === 'cancelled') continue;
    const key = `${day}:${meal}`;
    const at = new Date(a.startAt);
    const other = found.get(key);
    if (!other || at < other.at) found.set(key, { activityId: a.id, day, meal, at });
  }
  return [...found.values()];
}

/** Every dose of the trip, from its first day to its last, in time order. */
export function dosesOf(
  box: Pick<MedicineBox, 'home' | 'items'>,
  trip: Pick<Timeline['trip'], 'startDate' | 'endDate' | 'timeZone'>,
  meals: readonly MealStep[],
): Dose[] {
  const tz = trip.timeZone;
  const first = utcToZonedDate(new Date(trip.startDate), tz);
  const last = utcToZonedDate(new Date(trip.endDate), tz);
  const days = calendarDays(first, last);
  const doses = box.items.flatMap((medicine): Dose[] => {
    const { when } = medicine;
    if (when.kind === 'home')
      // A time at home can fall on the day before or after where the trip is.
      return calendarDays(addDays(first, -1), addDays(last, 1)).flatMap((date) => {
        const at = zonedDateTimeToUtc(date, when.time, box.home);
        const day = utcToZonedDate(at, tz);
        return day >= first && day <= last
          ? [{ id: `${medicine.id}:${date}`, medicine, at, day, activityId: null }]
          : [];
      });
    return days.map((day) => {
      const step =
        when.kind === 'meal' ? meals.find((m) => m.day === day && m.meal === when.meal) : undefined;
      return {
        id: `${medicine.id}:${day}`,
        medicine,
        at: step?.at ?? zonedDateTimeToUtc(day, when.time, tz),
        day,
        activityId: step?.activityId ?? null,
      };
    });
  });
  return doses.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * What to show now: from 15 minutes before a dose until it is answered, the
 * next dose of the same medicine is due, or a day has gone by. So a medicine
 * never stands there twice, which could be read as "take two".
 */
export function dueDoses(doses: readonly Dose[], done: MedicineBox['done'], now: Date): Dose[] {
  const latest = new Map<string, Dose>();
  for (const dose of doses) {
    const start = dose.at.getTime() - DUE_MINUTES_BEFORE * MINUTE;
    // By name: morning and evening are two reminders of one medicine.
    if (start <= now.getTime()) latest.set(dose.medicine.name.trim().toLocaleLowerCase(), dose);
  }
  return [...latest.values()]
    .filter((d) => !done[d.id] && now.getTime() - d.at.getTime() < LATEST_MS)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** A time at home as the clock shows it there on a date, and by how many hours they differ. */
export function homeTimeThere(
  date: string,
  time: string,
  home: string,
  there: string,
): { time: string; dayShift: -1 | 0 | 1; hours: number } {
  const at = zonedDateTimeToUtc(date, time, home);
  const day = utcToZonedDate(at, there);
  const local = utcToZonedTime(at, there);
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const dayShift = day > date ? 1 : day < date ? -1 : 0;
  return {
    time: local,
    dayShift,
    hours: dayShift * 24 + (minutes(local) - minutes(time)) / 60,
  };
}

const isTime = (x: unknown): x is string => typeof x === 'string' && CLOCK.test(x);

function readTime(raw: unknown): MedicineTime | null {
  if (!raw || typeof raw !== 'object') return null;
  const { kind, time, meal } = raw as { kind?: unknown; time?: unknown; meal?: unknown };
  if (!isTime(time)) return null;
  if (kind === 'home' || kind === 'there') return { kind, time };
  const known = medicineMeals.find((m) => m === meal);
  return kind === 'meal' && known ? { kind, meal: known, time } : null;
}

export function isZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !zone) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** What the phone kept. Null when something is there that cannot be read, so nobody is told "nothing due". */
export function readBox(raw: string | null, phoneZone: string): MedicineBox | null {
  if (raw === null) return { home: phoneZone, items: [], done: {} };
  try {
    const kept = JSON.parse(raw) as { home?: unknown; items?: unknown; done?: unknown } | null;
    if (!kept || !Array.isArray(kept.items) || !isZone(kept.home)) return null;
    const items: Medicine[] = [];
    for (const item of kept.items as Partial<Medicine>[]) {
      const when = readTime(item?.when);
      if (typeof item?.id !== 'string' || typeof item.name !== 'string' || !when) return null;
      items.push({ id: item.id, name: item.name, when });
    }
    const done = Object.fromEntries(
      Object.entries((kept.done ?? {}) as Record<string, unknown>).filter(
        (e): e is [string, 'taken' | 'left'] => e[1] === 'taken' || e[1] === 'left',
      ),
    );
    return { home: kept.home, items, done };
  } catch {
    return null;
  }
}
