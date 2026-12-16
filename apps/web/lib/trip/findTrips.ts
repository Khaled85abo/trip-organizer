import {
  isOrganizerRole,
  tripIsOver,
  utcToZonedDate,
  type TripMemberRole,
} from '@trip-organizer/shared';
import type { TripSummary } from '@/lib/parse/trips';

/**
 * Finding a trip on the trip list: the two views (upcoming and ended), a
 * search over names and places, and filters by the member's role and the
 * year. Pure, so the list and its tests share it.
 */
export type TripView = 'upcoming' | 'ended';
export const tripViews = ['upcoming', 'ended'] as const satisfies readonly TripView[];

/** The card's role badges, with owners and co-organizers together. */
export type RoleFilter = 'organizer' | 'helper' | 'member';
const roleOrder: RoleFilter[] = ['organizer', 'helper', 'member'];

export interface TripFilters {
  query: string;
  role: RoleFilter | null;
  /** A four-digit year, of the trip's first day in its own time zone. */
  year: string | null;
}
export const noFilters: TripFilters = { query: '', role: null, year: null };

export function isTripView(value: unknown): value is TripView {
  return value === 'upcoming' || value === 'ended';
}

/** A trip is over once it is wrapped or archived, or its last day is behind it. */
export function isEnded(trip: TripSummary, now: Date = new Date()): boolean {
  return trip.status === 'archived' || trip.status === 'wrapped' || tripIsOver(trip, now);
}

/** Upcoming trips (the ones happening now included) soonest first; ended ones newest first. */
export function splitTrips(
  trips: TripSummary[],
  now: Date = new Date(),
): Record<TripView, TripSummary[]> {
  const upcoming = trips
    .filter((t) => !isEnded(t, now))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const ended = trips
    .filter((t) => isEnded(t, now))
    .sort((a, b) => b.endDate.localeCompare(a.endDate));
  return { upcoming, ended };
}

/** The view the list opens on: the one asked for, else upcoming unless only ended trips exist. */
export function initialView(
  split: Record<TripView, TripSummary[]>,
  requested: TripView | undefined,
): TripView {
  if (requested) return requested;
  return split.upcoming.length || !split.ended.length ? 'upcoming' : 'ended';
}

export function roleGroup(role: TripMemberRole): RoleFilter {
  if (isOrganizerRole(role)) return 'organizer';
  return role === 'helper' ? 'helper' : 'member';
}

export function tripYear(trip: Pick<TripSummary, 'startDate' | 'timeZone'>): string {
  return utcToZonedDate(new Date(trip.startDate), trip.timeZone).slice(0, 4);
}

/** The roles the member has across these trips, in the badges' order. */
export function roleOptions(trips: TripSummary[]): RoleFilter[] {
  const present = new Set(trips.map((t) => roleGroup(t.role)));
  return roleOrder.filter((r) => present.has(r));
}

/** The years these trips start in, newest first. */
export function yearOptions(trips: TripSummary[]): string[] {
  return [...new Set(trips.map(tripYear))].sort((a, b) => b.localeCompare(a));
}

/** Lower case without accents, so "stromkajen" finds "Strömkajen" and "tromso" finds "Tromsø". */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/đ/g, 'd')
    .replace(/ł/g, 'l');
}

/** Every word of the search appears in the trip's name (in any of its languages) or its place. */
export function matchesQuery(trip: TripSummary, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = fold(
    [trip.title.default, ...Object.values(trip.title.i18n ?? {}), trip.destination ?? ''].join(' '),
  );
  return words.every((w) => haystack.includes(w));
}

export function filterTrips(trips: TripSummary[], filters: TripFilters): TripSummary[] {
  return trips.filter(
    (t) =>
      (!filters.role || roleGroup(t.role) === filters.role) &&
      (!filters.year || tripYear(t) === filters.year) &&
      matchesQuery(t, filters.query),
  );
}

export function hasFilters(filters: TripFilters): boolean {
  return Boolean(filters.query.trim() || filters.role || filters.year);
}

/** Search and filters appear from this many trips on; fewer fit on a screen or two. */
export const FIND_FROM = 4;
