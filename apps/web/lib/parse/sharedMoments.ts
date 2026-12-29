'use client';

import { useQuery } from '@tanstack/react-query';
import {
  MAX_BIG_SCREENS,
  MAX_PINS_PER_TRIP,
  storyTextFor,
  type BigScreenMode,
  type BuiltYear,
  type CapsuleView,
  type GeoPoint,
  type Language,
  type PlaceStoryOption,
  type StoryCredit,
  type StoryText,
  type StoryTexts,
  type SyncMoment,
  type SyncMomentAnswer,
} from '@trip-organizer/shared';
import { threeOf } from '@/lib/moments/lookBack';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { clockOffset, clockSample, type ClockSample } from '@/lib/sync/clock';
import { loadParse, type Parse } from './client';
import { cloud } from './cloud';
import { useLiveInvalidation } from './liveQuery';
import { useParseSession } from './ParseSessionProvider';

/**
 * Reads for the shared moments (docs/plans/shared-moments.md). Writes go
 * through Cloud functions; the ACL decides what a query returns.
 */

const byTrip = (Parse: Parse, className: string, tripId: string) =>
  new Parse.Query(className).equalTo('trip', Parse.Object.extend('Trip').createWithoutData(tripId));

// --- Stories of places ---------------------------------------------------------------

export interface PlaceStoryItem {
  id: string;
  activityId: string;
  wikidataId: string | null;
  /** The article in the reader's language, else in one there is; null for the organizers' words alone. */
  article: (StoryText & { language: Language }) | null;
  built: BuiltYear | null;
  note: string;
  /** The picture's colour and shape, when there is one. */
  hasImage: boolean;
  credit: StoryCredit | null;
  /** Where the step was when the story was added. */
  geo: GeoPoint | null;
  /** Wikipedia was busy: an organizer can fetch the rest. */
  incomplete: boolean;
}

export const storiesKey = (tripId: string) => ['trip', tripId, 'stories'] as const;

/** The trip's stories, each in one language: what the phone keeps stays small. */
export async function fetchPlaceStories(
  tripId: string,
  locale: string,
  sessionToken: string,
): Promise<PlaceStoryItem[]> {
  const Parse = await loadParse();
  const rows = await byTrip(Parse, 'PlaceStory', tripId).limit(500).find({ sessionToken });
  return rows.map((r) => {
    const found = storyTextFor((r.get('texts') as StoryTexts | undefined) ?? {}, locale);
    return {
      id: r.id!,
      activityId: (r.get('activity') as { id: string }).id,
      wikidataId: r.get('wikidataId') ?? null,
      article: found ? { ...found.text, language: found.language } : null,
      built: r.get('built') ?? null,
      note: r.get('note') ?? '',
      hasImage: Boolean(r.get('imageInfo')),
      credit: r.get('credit') ?? null,
      geo: r.get('geo') ?? null,
      incomplete: r.get('incomplete') === true,
    };
  });
}

/** Kept live, and kept on the phone with the trip. */
export function usePlaceStories(tripId: string, locale: string) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation(
    (Parse) => byTrip(Parse, 'PlaceStory', tripId),
    sessionToken,
    storiesKey(tripId),
    [tripId, 'PlaceStory'],
  );
  return useQuery({
    queryKey: [...storiesKey(tripId), locale],
    enabled: Boolean(sessionToken),
    staleTime: 5 * 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: () => fetchPlaceStories(tripId, locale, sessionToken),
  });
}

/** What Wikipedia has about the step's place, or about the words searched for. Organizers only. */
export function usePlaceStoryOptions(activityId: string, language: string, query: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: ['placeStoryOptions', activityId, language, query],
    staleTime: 10 * 60_000,
    // Asked again only when the organizer asks: Wikipedia counts every request.
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: () =>
      cloud<{ enabled: boolean; options: PlaceStoryOption[] }>(
        'placeStoryOptions',
        { activityId, language, ...(query ? { query } : {}) },
        sessionToken,
      ),
  });
}

// --- Our map ---------------------------------------------------------------------------

export interface MapPinItem {
  id: string;
  memberId: string;
  geo: GeoPoint;
  text: string;
  photoId: string | null;
  createdAt: string;
}

export const pinsKey = (tripId: string) => ['trip', tripId, 'pins'] as const;

/** The places members put on the trip's map, newest first; kept live and kept on the phone. */
export function useMapPins(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation((Parse) => byTrip(Parse, 'MapPin', tripId), sessionToken, pinsKey(tripId), [
    tripId,
    'MapPin',
  ]);
  return useQuery({
    queryKey: pinsKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<MapPinItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'MapPin', tripId)
        .descending('createdAt')
        .limit(MAX_PINS_PER_TRIP)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        memberId: (r.get('tripMember') as { id: string }).id,
        geo: r.get('geo') as GeoPoint,
        text: r.get('text') ?? '',
        photoId: (r.get('photo') as { id: string } | undefined)?.id ?? null,
        createdAt: (r.createdAt ?? new Date()).toISOString(),
      }));
    },
  });
}

// --- Keep my meal for later --------------------------------------------------------------

export const mealKeepsKey = (tripId: string) => ['trip', tripId, 'mealKeeps'] as const;

/** The meals this member asked the kitchen to keep: nobody else can read them. */
export function useMealKeeps(tripId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: mealKeepsKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    gcTime: KEPT_GC_TIME,
    queryFn: async (): Promise<string[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'MealKeep', tripId).limit(500).find({ sessionToken });
      return rows.map((r) => (r.get('activity') as { id: string }).id);
    },
  });
}

// --- Big-screen links ----------------------------------------------------------------------

export interface BigScreenItem {
  id: string;
  name: string;
  mode: BigScreenMode;
  /** When a screen last asked, to the minute; null before the first time. */
  lastSeenAt: string | null;
}

export const bigScreensKey = (tripId: string) => ['trip', tripId, 'bigScreens'] as const;

/** The trip's screens, oldest first; organizers only. */
export function useBigScreens(tripId: string) {
  const { sessionToken } = useParseSession();
  useLiveInvalidation(
    (Parse) => byTrip(Parse, 'BigScreen', tripId),
    sessionToken,
    bigScreensKey(tripId),
    [tripId, 'BigScreen'],
  );
  return useQuery({
    queryKey: bigScreensKey(tripId),
    enabled: Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: async (): Promise<BigScreenItem[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'BigScreen', tripId)
        .ascending('createdAt')
        .limit(MAX_BIG_SCREENS)
        .find({ sessionToken });
      return rows.map((r) => ({
        id: r.id!,
        name: r.get('name') ?? '',
        mode: r.get('mode') as BigScreenMode,
        lastSeenAt: (r.get('lastSeenAt') as Date | undefined)?.toISOString() ?? null,
      }));
    },
  });
}

// --- Phones in sync --------------------------------------------------------------------------

export const syncMomentKey = (tripId: string) => ['trip', tripId, 'syncMoment'] as const;

/** Questions to the server's clock while a moment is on its way: the quickest answer counts. */
const CLOCK_SAMPLES = 3;
/** A slow connection asks fewer: the phone must be ready in time. */
const CLOCK_BUDGET_MS = 1_500;

/** What the trip's phones do together right now, and how far off this phone's clock is. */
export function useSyncMoment(tripId: string) {
  const { sessionToken } = useParseSession();
  const key = syncMomentKey(tripId);
  useLiveInvalidation((Parse) => byTrip(Parse, 'SyncMoment', tripId), sessionToken, key, [
    tripId,
    'SyncMoment',
  ]);
  return useQuery({
    queryKey: key,
    enabled: Boolean(sessionToken),
    staleTime: 30_000,
    queryFn: async (): Promise<{ moment: SyncMoment | null; offset: number }> => {
      const samples: ClockSample[] = [];
      const ask = async () => {
        const askedAt = Date.now();
        const answer = await cloud<SyncMomentAnswer>('syncMoment', { tripId }, sessionToken);
        samples.push(clockSample(askedAt, answer.now, Date.now()));
        return answer.moment;
      };
      const begun = Date.now();
      let moment = await ask();
      while (moment && samples.length < CLOCK_SAMPLES && Date.now() - begun < CLOCK_BUDGET_MS)
        moment = await ask();
      return { moment, offset: clockOffset(samples) };
    },
  });
}

// --- The time capsule --------------------------------------------------------------------------

export const capsuleKey = (tripId: string) => ['trip', tripId, 'capsule'] as const;

/** What the member may see of the capsule now: the server decides, the notes are never queried. */
export function useCapsule(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: capsuleKey(tripId),
    enabled: enabled && Boolean(sessionToken),
    staleTime: 60_000,
    queryFn: () => cloud<CapsuleView>('capsule', { tripId }, sessionToken),
  });
}

/** At most this many of the trip's newest photos are looked at for the three. */
const LOOK_BACK_AMONG = 300;

/** Three photos from across the trip, for looking back; none hidden and no videos. */
export function useThreePhotos(tripId: string) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: ['trip', tripId, 'threePhotos'],
    enabled: Boolean(sessionToken),
    staleTime: 60 * 60_000,
    queryFn: async (): Promise<string[]> => {
      const Parse = await loadParse();
      const rows = await byTrip(Parse, 'Photo', tripId)
        .notEqualTo('hidden', true)
        .notEqualTo('mediaType', 'video')
        .select('takenAt')
        .descending('createdAt')
        .limit(LOOK_BACK_AMONG)
        .find({ sessionToken });
      const taken = (r: (typeof rows)[number]) =>
        ((r.get('takenAt') as Date | undefined) ?? r.createdAt ?? new Date(0)).getTime();
      return threeOf(rows.sort((a, b) => taken(a) - taken(b))).map((r) => r.id!);
    },
  });
}
