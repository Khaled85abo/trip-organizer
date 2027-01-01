import { utcToZonedDate, zonedDateTimeToUtc } from '@trip-organizer/shared';
import {
  addDays,
  DAYS_AFTER,
  inKeepWindow,
  TICKET_HOURS_AFTER,
  TICKET_HOURS_BEFORE,
  type TripWindowDates,
} from './keep';

/**
 * The screens the service worker keeps for opening the app without signal
 * (docs/plans/offline.md, step 3, D1). The page decides which, from the
 * trips and timelines it keeps (lib/offline/keep.ts); the worker
 * (public/sw.js) fetches them ahead, serves its copies when the network
 * fails, and drops the rest.
 */

/** The worker's cache of kept screens: the same name in public/sw.js (`SCREENS`). */
export const SCREENS_CACHE = 'kept-screens';

/** What an organizer or a group guide needs on the way as well. */
export const GUIDE_SCREENS = ['/roll-call'] as const;

/** A trip's screens the member uses on the way (after `/{locale}/trips/{id}`). Organizer tools never. */
export const TRIP_SCREENS = [
  '',
  '/list',
  '/map',
  '/todo',
  '/emergency',
  '/documents',
  '/directory',
  '/allergy-card',
  '/today',
  '/find',
  '/packing',
  '/passport',
  '/questions',
  '/our-map',
  '/medicine',
  '/prayer',
  '/good-to-know',
  '/soundtrack',
] as const;

export interface KeptTripScreens {
  id: string;
  /** Its first day's start, in its own time zone: from then on it is the trip happening. */
  start: string;
  /** Its last day's end. */
  end: string;
  /** When its window closes: the worker drops its screens even if the app is not opened again. */
  until: string;
  screens: string[];
}

export interface KeepScreensMessage {
  type: 'keep-screens';
  locale: string;
  trips: KeptTripScreens[];
}

export interface ScreensTrip extends TripWindowDates {
  id: string;
}

export interface ScreensActivity {
  id: string;
  startAt: string;
  endAt: string | null;
}

const HOUR = 3_600_000;

/** A local midnight, as an instant. */
const midnight = (date: string, timeZone: string) =>
  zonedDateTimeToUtc(date, '00:00', timeZone).toISOString();

/**
 * What the worker should keep now: each trip in its window, with its screens
 * and the pages of its steps near in time (from 48 hours before a step until
 * 24 hours after, like its tickets).
 */
export function screensToKeep(
  locale: string,
  trips: ScreensTrip[],
  activities: Map<string, ScreensActivity[]>,
  now: Date = new Date(),
  /** The trips this member guides or organizes. */
  guides: ReadonlySet<string> = new Set(),
): KeepScreensMessage {
  const t = now.getTime();
  const kept = trips
    .filter((trip) => inKeepWindow(trip, now))
    .map((trip): KeptTripScreens => {
      const first = utcToZonedDate(new Date(trip.startDate), trip.timeZone);
      const last = utcToZonedDate(new Date(trip.endDate), trip.timeZone);
      const near = (activities.get(trip.id) ?? []).filter((a) => {
        const start = Date.parse(a.startAt);
        const end = Date.parse(a.endAt ?? a.startAt);
        return start - TICKET_HOURS_BEFORE * HOUR <= t && t <= end + TICKET_HOURS_AFTER * HOUR;
      });
      return {
        id: trip.id,
        start: midnight(first, trip.timeZone),
        end: midnight(addDays(last, 1), trip.timeZone),
        until: midnight(addDays(last, DAYS_AFTER + 1), trip.timeZone),
        screens: [
          ...TRIP_SCREENS,
          ...(guides.has(trip.id) ? GUIDE_SCREENS : []),
          ...near.map((a) => `/activity/${a.id}`),
        ],
      };
    });
  return { type: 'keep-screens', locale, trips: kept };
}

/** Tells the app's service worker something; nothing when there is none (development). */
export async function tellWorker(
  message: KeepScreensMessage | { type: 'forget'; signOut?: boolean },
): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
  if (!registration) return;
  // On the first visit the worker is still installing: the message waits for it.
  const worker = registration.active ?? (await navigator.serviceWorker.ready).active;
  worker?.postMessage(message);
}

/** The paths of the screens the worker holds a copy of now. */
export async function keptScreenPaths(): Promise<Set<string>> {
  if (typeof caches === 'undefined') return new Set();
  const cache = await caches.open(SCREENS_CACHE);
  const paths = (await cache.keys())
    .map((request) => new URL(request.url).pathname)
    .filter((path) => /^\/[a-z]{2,3}(-[A-Z]{2})?\/trips(\/|$)/.test(path));
  return new Set(paths);
}

/**
 * Forgets every kept screen (sign-out). `signOut` also drops this phone's
 * notifications (docs/plans/web-push.md, D5); *Clear* sends `forget` without it.
 */
export async function forgetKeptScreens(): Promise<void> {
  await tellWorker({ type: 'forget', signOut: true });
  if (typeof caches !== 'undefined') await caches.delete(SCREENS_CACHE).catch(() => false);
}
