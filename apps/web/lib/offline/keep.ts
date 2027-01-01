import type { DehydratedState, QueryKey } from '@tanstack/react-query';
import { utcToZonedDate } from '@trip-organizer/shared';
import { isOutboxKey } from './outboxRules';

/**
 * What the phone keeps for a trip without a connection, and for how long
 * (docs/plans/offline.md, section 4). The rule: only what the member needs
 * now, only while they need it.
 *
 * - Only trips in their window: from 2 days before they start to 1 day after
 *   they end, in the trip's own time zone (D2). Drafts and archived trips never.
 * - Only the member's own view: the trip list, the timeline (their own
 *   answers, choices and profile, everyone's names and roles), their documents
 *   and the group's, who's who, the weather and the map's route lines. Never
 *   chat, photos, live positions, help requests or organizer tools.
 * - Documents by time (D3): one tied to an activity from 48 hours before it
 *   until 24 hours after; one without an activity for the whole window. Never
 *   another member's, even for an organizer, who sees them online.
 * - The weather of today and the next 2 days only: up to a month of hours at
 *   every place took 95 % of the copy (700 KB for a two-week trip), and a
 *   forecast further ahead is refreshed online anyway.
 *
 * Pure: the persister applies it when saving and again when restoring, so a
 * trip whose window closed while the phone was put away never comes back.
 */
export const DAYS_BEFORE = 2;
export const DAYS_AFTER = 1;
export const TICKET_HOURS_BEFORE = 48;
export const TICKET_HOURS_AFTER = 24;
export const WEATHER_DAYS_AHEAD = 2;

/**
 * Kept queries stay in memory for as long as the app runs: a query dropped
 * from memory would be dropped from the phone's kept copy at the next save.
 * Their hooks and the fetch-ahead pass it (TanStack keeps the longest given).
 */
export const KEPT_GC_TIME = Infinity;

/** The kinds of a trip's queries (`['trip', id, kind, …]`) that are kept. */
const TRIP_KINDS = new Set([
  'timeline',
  'documents',
  'directory',
  'weather',
  'routes',
  // The group's shared packing items (docs/plans/day-companions.md, section 5).
  'packingItems',
  // The questions the organizers answered for everyone (docs/plans/quiet-helpers.md, section 3).
  'questions',
  // The stories of the steps' places, in the language they are read in; pictures need a connection.
  'stories',
  // Our map: the places members recommend (docs/plans/shared-moments.md, section 3).
  'pins',
  // The member's own meals to keep for later (section 4).
  'mealKeeps',
  // Good to know: the organizers' notes, holidays and rates (docs/plans/well-prepared.md, section 3).
  'goodToKnow',
  // The soundtrack, for the bus without a signal (docs/plans/in-good-company.md, section 4).
  'songs',
  // The member's journeys for the people at home: *I've landed* is tapped before there is a
  // signal (docs/plans/people-at-home.md, section 7).
  'home',
  // For organizers and guides: the roll call, to tick the group off without signal (section 6).
  'rollCall',
]);

/** The member's passport stamps (`['passport']`): kept for the trips in their window only. */
const isPassport = (key: QueryKey) => key.length === 1 && key[0] === 'passport';

export interface TripWindowDates {
  startDate: string;
  endDate: string;
  timeZone: string;
  status?: string;
}

const HOUR = 3_600_000;

/** A calendar date (`YYYY-MM-DD`) moved by whole days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Whether a trip is in its window today, in its own time zone. */
export function inKeepWindow(trip: TripWindowDates, now: Date = new Date()): boolean {
  if (trip.status === 'draft' || trip.status === 'archived') return false;
  const day = (instant: Date) => utcToZonedDate(instant, trip.timeZone);
  const today = day(now);
  return (
    addDays(day(new Date(trip.startDate)), -DAYS_BEFORE) <= today &&
    today <= addDays(day(new Date(trip.endDate)), DAYS_AFTER)
  );
}

const isTripList = (key: QueryKey) => key.length === 2 && key[0] === 'trips' && key[1] === 'mine';

const tripOf = (key: QueryKey): string | null =>
  key[0] === 'trip' && typeof key[1] === 'string' && TRIP_KINDS.has(key[2] as string)
    ? key[1]
    : null;

/** Whether a query is one the phone may keep (before the window and the trimming). */
export function isKeptKey(key: QueryKey): boolean {
  return isTripList(key) || isPassport(key) || tripOf(key) !== null;
}

interface KeptTimeline {
  trip: TripWindowDates;
  me: { memberId: string };
  activities: { id: string; startAt: string; endAt: string | null }[];
}

export interface KeptDocument {
  id: string;
  memberId: string | null;
  activityId: string | null;
}

export interface KeptDocumentTimeline {
  me: { memberId: string };
  activities: { id: string; startAt: string; endAt: string | null }[];
}

/**
 * A document the member keeps now: theirs or the group's, and its activity
 * near, or pinned ("Keep offline") for the trip's whole window. Its file
 * follows the same rule (lib/offline/files.ts).
 */
export function keepDocument(
  doc: KeptDocument,
  timeline: KeptDocumentTimeline,
  now: Date,
  pinned: ReadonlySet<string> = new Set(),
): boolean {
  if (doc.memberId !== null && doc.memberId !== timeline.me.memberId) return false;
  if (pinned.has(doc.id)) return true;
  const activity = doc.activityId
    ? timeline.activities.find((a) => a.id === doc.activityId)
    : undefined;
  // No activity (insurance, a packing list), or one the member cannot see: the whole window.
  if (!activity) return true;
  const start = Date.parse(activity.startAt);
  const end = Date.parse(activity.endAt ?? activity.startAt);
  const t = now.getTime();
  return start - TICKET_HOURS_BEFORE * HOUR <= t && t <= end + TICKET_HOURS_AFTER * HOUR;
}

/**
 * A document needed soon: the member's or the group's, with its step from 48
 * hours before until 24 hours after. Under the storage budget (step 7) only
 * these keep their files; pinned and step-less documents give way first.
 */
export function isDocumentSoon(
  doc: KeptDocument,
  timeline: KeptDocumentTimeline,
  now: Date,
): boolean {
  return doc.activityId !== null && timeline.activities.some((a) => a.id === doc.activityId)
    ? keepDocument(doc, timeline, now)
    : false;
}

interface KeptWeather {
  timeZone?: string;
  places?: { days: { date: string }[] }[];
}

/** The weather from today (the trip's day) to `WEATHER_DAYS_AHEAD` days on, at each place. */
function trimWeather(answer: KeptWeather, now: Date): KeptWeather {
  if (!answer.timeZone || !Array.isArray(answer.places)) return answer;
  const today = utcToZonedDate(now, answer.timeZone);
  const last = addDays(today, WEATHER_DAYS_AHEAD);
  const places = answer.places
    .map((place) => ({
      ...place,
      days: place.days.filter((day) => today <= day.date && day.date <= last),
    }))
    .filter((place) => place.days.length > 0);
  return { ...answer, places };
}

/** The part of a dehydrated cache the phone keeps now. */
export function trimForKeeping(
  state: DehydratedState,
  now: Date = new Date(),
  pinned: ReadonlySet<string> = new Set(),
): DehydratedState {
  const queries = state.queries.filter(
    (q) => isKeptKey(q.queryKey) && q.state.status === 'success' && q.state.data !== undefined,
  );

  // Each trip's dates: from the trip list, and from its timeline where there is one.
  const dates = new Map<string, TripWindowDates>();
  const timelines = new Map<string, KeptTimeline>();
  for (const q of queries) {
    if (isTripList(q.queryKey)) {
      for (const trip of q.state.data as (TripWindowDates & { id: string })[]) {
        dates.set(trip.id, trip);
      }
    } else if (q.queryKey[2] === 'timeline') {
      const timeline = q.state.data as KeptTimeline;
      timelines.set(q.queryKey[1] as string, timeline);
    }
  }
  for (const [id, timeline] of timelines) dates.set(id, timeline.trip);

  const kept: DehydratedState['queries'] = [];
  for (const q of queries) {
    if (isPassport(q.queryKey)) {
      const stamps = (q.state.data as { tripId: string }[]).filter((s) => {
        const trip = dates.get(s.tripId);
        return trip !== undefined && inKeepWindow(trip, now);
      });
      kept.push({ ...q, state: { ...q.state, data: stamps } });
      continue;
    }
    if (isTripList(q.queryKey)) {
      const trips = (q.state.data as TripWindowDates[]).filter((t) => inKeepWindow(t, now));
      kept.push({ ...q, state: { ...q.state, data: trips } });
      continue;
    }
    const tripId = q.queryKey[1] as string;
    const trip = dates.get(tripId);
    if (!trip || !inKeepWindow(trip, now)) continue;
    if (q.queryKey[2] === 'documents') {
      // Whose a document is comes from the timeline: without it, none is kept.
      const timeline = timelines.get(tripId);
      if (!timeline) continue;
      const docs = (q.state.data as KeptDocument[]).filter((d) =>
        keepDocument(d, timeline, now, pinned),
      );
      kept.push({ ...q, state: { ...q.state, data: docs } });
      continue;
    }
    if (q.queryKey[2] === 'weather') {
      const weather = trimWeather(q.state.data as KeptWeather, now);
      kept.push({ ...q, state: { ...q.state, data: weather } });
      continue;
    }
    kept.push(q);
  }
  // Of writes, only those waiting in the outbox (plan step 6): they go out once back online.
  const mutations = state.mutations.filter((m) => m.state.isPaused && isOutboxKey(m.mutationKey));
  return { mutations, queries: kept };
}

/** When the newest kept answer arrived, to say how old what is shown is. */
export function newestKept(state: DehydratedState): number | null {
  let newest: number | null = null;
  for (const q of state.queries) {
    if (q.state.dataUpdatedAt && (newest === null || q.state.dataUpdatedAt > newest)) {
      newest = q.state.dataUpdatedAt;
    }
  }
  return newest;
}
