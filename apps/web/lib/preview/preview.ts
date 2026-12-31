'use client';

import { useSyncExternalStore } from 'react';
import { travelProfileSchema, type TravelProfile } from '@trip-organizer/shared';

/**
 * *See the trip as…* (docs/plans/close-at-hand.md, section 3): an organizer
 * looks at the trip the way somebody else does. It lives in this tab only and
 * the server knows nothing about it. While it is on, the trip's screens get a
 * changed timeline (lib/preview/viewAs.ts) and nothing is written: neither to
 * the server (lib/parse/cloud.ts) nor to what the phone keeps
 * (lib/storage/local.ts). It starts and stops with a fresh page, so nothing of
 * either view is left in the other.
 */
export interface Persona {
  kind: 'member' | 'guide';
  profile: TravelProfile;
}

const KEY = 'to-preview';
let read: { raw: string | null; tripId: string; persona: Persona | null } = {
  raw: null,
  tripId: '',
  persona: null,
};

function stored() {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    // No storage, no preview.
  }
  if (raw === read.raw) return read;
  let next = { raw, tripId: '', persona: null as Persona | null };
  try {
    const value = JSON.parse(raw ?? 'null') as {
      tripId?: string;
      persona?: { kind?: string; profile?: unknown };
    } | null;
    if (value?.tripId && value.persona)
      next = {
        raw,
        tripId: value.tripId,
        persona: {
          kind: value.persona.kind === 'guide' ? 'guide' : 'member',
          profile: travelProfileSchema.parse(value.persona.profile ?? {}),
        },
      };
  } catch {
    // Not ours: no preview.
  }
  return (read = next);
}

const never = () => () => undefined;

/** Who the trip is shown to, when it is not oneself. Null on the server. */
export function usePreview(tripId: string | null): Persona | null {
  return useSyncExternalStore(
    never,
    () => (tripId && isPreviewing() && stored().tripId === tripId ? stored().persona : null),
    () => null,
  );
}

/** Whether the screen on show is a preview: only inside the trip it was started in. */
export function isPreviewing(): boolean {
  if (typeof window === 'undefined') return false;
  const { tripId, persona } = stored();
  return Boolean(persona) && window.location.pathname.split('/').includes(tripId);
}

/** The same for a component that knows no trip, such as the bell. */
export function useIsPreviewing(): boolean {
  return useSyncExternalStore(never, isPreviewing, () => false);
}

/** Whether this tab holds a preview, inside its trip or not. */
export function hasPreview(): boolean {
  return typeof window !== 'undefined' && stored().persona !== null;
}

export function startPreview(tripId: string, persona: Persona, url: string) {
  sessionStorage.setItem(KEY, JSON.stringify({ tripId, persona }));
  window.location.assign(url);
}

export function stopPreview(url: string) {
  forgetPreview();
  window.location.assign(url);
}

/** Also at sign-out: the next account in this tab starts as itself. */
export function forgetPreview() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}

// --- What may still run ----------------------------------------------------------------

/**
 * The Cloud functions a preview may call: those that only read, and the few
 * that are about the organizer in person whatever the screen shows (an open
 * safety check, a location they are sharing). Anything else is refused, a new
 * function too until it is listed here.
 */
const ALLOWED = new Set([
  'auroraForecast',
  'bigScreenScene',
  'fileUrls',
  'goodToKnow',
  'myAccess',
  'pushConfig',
  'rideBoard',
  'rollCall',
  'safetyCheckStatus',
  'sceneSets',
  'searchPlaces',
  'slotAvailability',
  'syncMoment',
  'tripBook',
  'tripDoors',
  'tripHolidays',
  'tripRoutes',
  'tripWeather',
  'tripWishes',
  'answerSafetyCheck',
  'endLocationShare',
  'stopSharingLocation',
  'updateHelpLocation',
  'updateLocationShare',
  // The browser's own address for notifications, renewed when the app opens.
  'savePushSubscription',
]);

/** What screens read by themselves about one person, or for organizers: left out without a word. */
const PERSONAL = new Set([
  'capsule',
  'chatInbox',
  'facilityNeeds',
  'getCompletion',
  'markChatRead',
  'mealCheckReport',
  'moodReport',
  'myDayLines',
  'sittingOut',
]);

const REFUSED = 'to-preview-refused';

export class PreviewOnly extends Error {
  constructor() {
    super('Nothing is sent from a preview');
  }
}

/** Throws in a preview, unless the function may run; the strip on top says why nothing happened. */
export function refuseInPreview(name?: string) {
  if (!isPreviewing() || (name && ALLOWED.has(name))) return;
  if (!name || !PERSONAL.has(name)) window.dispatchEvent(new Event(REFUSED));
  throw new PreviewOnly();
}

export function onPreviewRefused(listener: () => void) {
  window.addEventListener(REFUSED, listener);
  return () => window.removeEventListener(REFUSED, listener);
}

/** For lists a preview shows empty. */
export function none<T>(): T[] {
  return [];
}
