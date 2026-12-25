'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useEffect, useState } from 'react';
import { fetchTripWeather, tripWeatherKey } from '@/components/weather/WeatherSceneProvider';
import { fetchFileUrls } from '@/lib/files/urls';
import { filesToKeep, keepFiles, type KeptFileRef } from '@/lib/offline/files';
import { inKeepWindow, KEPT_GC_TIME } from '@/lib/offline/keep';
import { usePins } from '@/lib/offline/pins';
import { screensToKeep, tellWorker, type ScreensActivity } from '@/lib/offline/screens';
import { documentsKey, fetchDocuments } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchTimeline, timelineKey } from '@/lib/parse/timeline';
import { fetchMyTrips, myTripsKey, type TripSummary } from '@/lib/parse/trips';
import { useConnection } from '@/lib/pwa/connection';

/** What a trip keeps follows its timeline, documents and weather: a change keeps again, after this pause. */
const RECHECK_MS = 2_000;
const FOLLOWED = new Set(['timeline', 'documents', 'weather']);

/** Fetched ahead again once older than this; screens open on the trip refresh it sooner. */
const AHEAD_STALE_MS = 10 * 60_000;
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
 * nothing. Renders nothing.
 */
export function KeepAhead() {
  const { sessionToken, userId } = useParseSession();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { online } = useConnection();
  const pins = usePins(userId);
  const revision = useFollowedChanges(queryClient);
  const { data: trips } = useQuery({
    queryKey: myTripsKey,
    queryFn: () => fetchMyTrips({ sessionToken, userId }),
    ...ahead,
  });

  useEffect(() => {
    if (!online || !trips) return;
    const now = new Date();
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
      return {
        steps: timeline.activities,
        files: filesToKeep(timeline, await documents, await weather, pins, now),
      };
    };
    void (async () => {
      const activities = new Map<string, ScreensActivity[]>();
      const files: KeptFileRef[] = [];
      let complete = true;
      await Promise.all(
        trips
          .filter((trip) => inKeepWindow(trip, now))
          .map((trip) =>
            keepTrip(trip).then(
              (kept) => {
                activities.set(trip.id, kept.steps);
                files.push(...kept.files);
              },
              () => {
                complete = false;
              },
            ),
          ),
      );
      // Sent even with no trip in its window: the worker then drops what it held.
      await tellWorker(screensToKeep(locale, trips, activities, now));
      // Files are dropped only when every trip answered: a failed timeline must not cost its files.
      if (complete) {
        await keepFiles(files, (className, ids, variant) =>
          fetchFileUrls(className, ids, variant, sessionToken),
        );
      }
    })();
  }, [online, trips, queryClient, sessionToken, userId, locale, pins, revision]);

  return null;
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
