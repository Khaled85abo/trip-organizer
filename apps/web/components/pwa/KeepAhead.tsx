'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { activityArt } from '@/components/art/kinds';
import { warmArt } from '@/components/art/packs';
import { fetchTripWeather, tripWeatherKey } from '@/components/weather/WeatherSceneProvider';
import { fetchFileUrls } from '@/lib/files/urls';
import { filesToKeep, keepFiles, type KeptFileRef } from '@/lib/offline/files';
import {
  enforceBudget,
  isTight,
  KEEP_AGAIN_EVENT,
  lastSweep,
  markSwept,
} from '@/lib/offline/budget';
import { inKeepWindow, isDocumentSoon, KEPT_GC_TIME } from '@/lib/offline/keep';
import { usePins } from '@/lib/offline/pins';
import { keepingAllowed } from '@/lib/offline/store';
import { screensToKeep, tellWorker, type ScreensActivity } from '@/lib/offline/screens';
import { documentsKey, fetchDocuments } from '@/lib/parse/media';
import { fetchHome, homeKey } from '@/lib/parse/atHome';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchPlaceStories, storiesKey } from '@/lib/parse/sharedMoments';
import { isGuideRole } from '@trip-organizer/shared';
import { fetchGoodToKnow, fetchRollCall, goodToKnowKey, rollCallKey } from '@/lib/parse/prepared';
import { fetchTimeline, timelineKey } from '@/lib/parse/timeline';
import { fetchMyTrips, myTripsKey, type TripSummary } from '@/lib/parse/trips';
import { useConnection } from '@/lib/pwa/connection';

/** What a trip keeps follows its timeline, documents and weather: a change keeps again, after this pause. */
const RECHECK_MS = 2_000;
const FOLLOWED = new Set(['timeline', 'documents', 'weather']);
/** The daily sweep (step 7): windows closed, the budget kept, even when nothing changed. */
const SWEEP_MS = 24 * 3_600_000;

/** Fetched ahead again once older than this; screens open on the trip refresh it sooner. */
const AHEAD_STALE_MS = 10 * 60_000;
/** A list of trips this fresh is not asked for again. */
const JUST_ASKED_MS = 5_000;
const ahead = { staleTime: AHEAD_STALE_MS, gcTime: KEPT_GC_TIME } as const;

/**
 * Fetches ahead, while there is a connection, what the phone keeps of each
 * trip in its window (docs/plans/offline.md, step 2): the timeline, the
 * documents and the weather. So the events are there without signal even
 * when the member never opened those screens. Then it tells the service
 * worker which screens to keep for opening without signal (step 3): the
 * trip's own and its steps near in time; and keeps the files they show
 * (step 4): the cover, the plates of the next days' weather, the documents
 * kept (pinned ones for the whole trip). Trips outside their window cost
 * nothing. Then it keeps the whole under the storage budget (step 7): the
 * map's streets go first, then documents not needed in the next 48 hours.
 * It runs again once a day, and after *Clear* in Settings. Renders nothing.
 */
export function KeepAhead() {
  const { sessionToken, userId } = useParseSession();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { online } = useConnection();
  const pins = usePins(userId);
  const revision = useFollowedChanges(queryClient);
  const sweep = useDailySweep();
  const { data: trips } = useQuery({
    queryKey: myTripsKey,
    queryFn: () => fetchMyTrips({ sessionToken, userId }),
    ...ahead,
  });

  useEffect(() => {
    if (!online || !trips) return;
    const now = new Date();
    // Over the budget lately: documents not needed soon stay out instead of coming back.
    const tight = isTight(now.getTime());
    const keepTrip = async (trip: TripSummary) => {
      const timeline = await queryClient.fetchQuery({
        queryKey: timelineKey(trip.id),
        queryFn: () => fetchTimeline(trip.id, { sessionToken, userId }),
        ...ahead,
      });
      const documents = queryClient
        .fetchQuery({
          queryKey: documentsKey(trip.id),
          queryFn: () => fetchDocuments(trip.id, sessionToken),
          ...ahead,
        })
        .catch(() => []);
      // The stories of its places, read on the way there, where the signal is often gone.
      void queryClient.prefetchQuery({
        queryKey: [...storiesKey(trip.id), locale],
        queryFn: () => fetchPlaceStories(trip.id, locale, sessionToken),
        ...ahead,
      });
      void queryClient.prefetchQuery({
        queryKey: goodToKnowKey(trip.id),
        queryFn: () => fetchGoodToKnow(trip.id, sessionToken),
        ...ahead,
      });
      if (timeline.trip.settings.atHome)
        void queryClient.prefetchQuery({
          queryKey: homeKey(trip.id),
          queryFn: () => fetchHome(trip.id, sessionToken),
          ...ahead,
        });
      // The drawings of its steps, those that load when first shown.
      warmArt(timeline.activities.map(activityArt));
      const guide = isGuideRole(timeline.me.role);
      if (guide)
        void queryClient.prefetchQuery({
          queryKey: rollCallKey(trip.id),
          queryFn: () => fetchRollCall(trip.id, sessionToken),
          ...ahead,
        });
      // A trip without a known place has no weather (WeatherSceneProvider asks the same).
      const anyPlace =
        Boolean(timeline.trip.destinationGeo) || timeline.activities.some((a) => a.location?.geo);
      const weather = anyPlace
        ? queryClient
            .fetchQuery({
              queryKey: tripWeatherKey(trip.id),
              queryFn: () => fetchTripWeather(trip.id, sessionToken),
              ...ahead,
            })
            .catch(() => undefined)
        : undefined;
      const docs = await documents;
      return {
        steps: timeline.activities,
        guide,
        files: filesToKeep(timeline, docs, await weather, pins, now, tight),
        soon: docs.filter((d) => isDocumentSoon(d, timeline, now)).map((d) => d.id),
      };
    };
    void (async () => {
      const activities = new Map<string, ScreensActivity[]>();
      const files: KeptFileRef[] = [];
      const soon = new Set<string>();
      const guides = new Set<string>();
      let complete = true;
      await Promise.all(
        trips
          .filter((trip) => inKeepWindow(trip, now))
          .map((trip) =>
            keepTrip(trip).then(
              (kept) => {
                activities.set(trip.id, kept.steps);
                if (kept.guide) guides.add(trip.id);
                files.push(...kept.files);
                for (const id of kept.soon) soon.add(id);
              },
              () => {
                complete = false;
              },
            ),
          ),
      );
      // The list may be the phone's copy, older than a trip just made or joined. Before the worker
      // lets everything go, the server is asked; another list runs all this again.
      if (complete && !activities.size) {
        const asked = await queryClient
          .fetchQuery({
            queryKey: myTripsKey,
            queryFn: () => fetchMyTrips({ sessionToken, userId }),
            staleTime: JUST_ASKED_MS,
          })
          .catch(() => null);
        if (!asked || queryClient.getQueryData(myTripsKey) !== trips) return;
      }
      // Signed out meanwhile: the copy was wiped, and nothing comes back.
      if (!keepingAllowed()) return;
      // Sent even with no trip in its window: the worker then drops what it held.
      await tellWorker(screensToKeep(locale, trips, activities, now, guides));
      // Files are dropped only when every trip answered: a failed timeline must not cost its files.
      if (complete && keepingAllowed()) {
        await keepFiles(files, (className, ids, variant) =>
          fetchFileUrls(className, ids, variant, sessionToken),
        );
      }
      // Under the budget: the map's streets first, then documents not needed soon.
      if (!keepingAllowed()) return;
      await enforceBudget(soon, pins).catch(() => null);
      markSwept();
    })();
  }, [online, trips, queryClient, sessionToken, userId, locale, pins, revision, sweep]);

  return null;
}

/**
 * A count that grows once a day (the daily sweep: windows closed, the budget
 * kept), when the app comes back after a day away, and after *Clear*.
 */
function useDailySweep(): number {
  const [sweep, setSweep] = useState(0);
  useEffect(() => {
    const again = () => setSweep((n) => n + 1);
    const due = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastSweep() >= SWEEP_MS) again();
    };
    const timer = setInterval(again, SWEEP_MS);
    document.addEventListener('visibilitychange', due);
    window.addEventListener(KEEP_AGAIN_EVENT, again);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', due);
      window.removeEventListener(KEEP_AGAIN_EVENT, again);
    };
  }, []);
  return sweep;
}

/**
 * A count that grows when a trip's timeline, documents or weather really
 * change (a ticket added on the way, a new step): what is kept follows. A
 * refetch with the same answer keeps TanStack's shared data, so it costs nothing.
 */
function useFollowedChanges(queryClient: ReturnType<typeof useQueryClient>): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const seen = new Map<string, unknown>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      const [scope, , kind] = event.query.queryKey as unknown[];
      if (scope !== 'trip' || !FOLLOWED.has(kind as string)) return;
      const data = event.query.state.data;
      const before = seen.get(event.query.queryHash);
      seen.set(event.query.queryHash, data);
      // The first answer seen is what this pass fetched itself.
      if (before === undefined || before === data) return;
      clearTimeout(timer);
      timer = setTimeout(() => setRevision((r) => r + 1), RECHECK_MS);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [queryClient]);
  return revision;
}
