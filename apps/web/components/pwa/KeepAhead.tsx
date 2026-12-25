'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale } from 'next-intl';
import { useEffect } from 'react';
import { fetchTripWeather, tripWeatherKey } from '@/components/weather/WeatherSceneProvider';
import { inKeepWindow, KEPT_GC_TIME } from '@/lib/offline/keep';
import { screensToKeep, tellWorker, type ScreensActivity } from '@/lib/offline/screens';
import { documentsKey, fetchDocuments } from '@/lib/parse/media';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { fetchTimeline, timelineKey } from '@/lib/parse/timeline';
import { fetchMyTrips, myTripsKey, type TripSummary } from '@/lib/parse/trips';
import { useConnection } from '@/lib/pwa/connection';

/** Fetched ahead again once older than this; screens open on the trip refresh it sooner. */
const AHEAD_STALE_MS = 10 * 60_000;
const ahead = { staleTime: AHEAD_STALE_MS, gcTime: KEPT_GC_TIME } as const;

/**
 * Fetches ahead, while there is a connection, what the phone keeps of each
 * trip in its window (docs/plans/offline.md, step 2): the timeline, the
 * documents and the weather. So the events are there without signal even
 * when the member never opened those screens. Then it tells the service
 * worker which screens to keep for opening without signal (step 3): the
 * trip's own and its steps near in time. Trips outside their window cost
 * nothing. Renders nothing.
 */
export function KeepAhead() {
  const { sessionToken, userId } = useParseSession();
  const locale = useLocale();
  const queryClient = useQueryClient();
  const { online } = useConnection();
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
      void queryClient.prefetchQuery({
        queryKey: documentsKey(trip.id),
        queryFn: () => fetchDocuments(trip.id, sessionToken),
        ...ahead,
      });
      // A trip without a known place has no weather (WeatherSceneProvider asks the same).
      const anyPlace =
        Boolean(timeline.trip.destinationGeo) || timeline.activities.some((a) => a.location?.geo);
      if (anyPlace) {
        void queryClient.prefetchQuery({
          queryKey: tripWeatherKey(trip.id),
          queryFn: () => fetchTripWeather(trip.id, sessionToken),
          ...ahead,
        });
      }
      return timeline.activities;
    };
    void (async () => {
      const activities = new Map<string, ScreensActivity[]>();
      await Promise.all(
        trips
          .filter((trip) => inKeepWindow(trip, now))
          .map((trip) =>
            keepTrip(trip).then(
              (steps) => void activities.set(trip.id, steps),
              () => undefined,
            ),
          ),
      );
      // Sent even with no trip in its window: the worker then drops what it held.
      await tellWorker(screensToKeep(locale, trips, activities, now));
    })();
  }, [online, trips, queryClient, sessionToken, userId, locale]);

  return null;
}
