'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useNow } from 'next-intl';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  lightAt,
  plateFor,
  seasonAt,
  windLeanDeg,
  type GeoPoint,
  type SceneState,
} from '@trip-organizer/shared';
import { isDev } from '@/lib/env';
import { useFileUrls } from '@/lib/files/urls';
import { useTripSegment } from '@/lib/navigation/place';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useTimeline, type TimelineActivity, type TripInfo } from '@/lib/parse/timeline';
import { useSimpleView } from '@/lib/simple/useSimpleView';
import { parseWeatherOverride } from '@/lib/weather/override';
import { stepWeather, type StepWeather, type TripWeatherAnswer } from '@/lib/weather/stepWeather';

/**
 * The weather of a trip's My Trip screen (docs/plans/weather-scenes.md, 3 and
 * 4.3). The Journey publishes the step in focus; once the path has settled
 * (nothing changes mid-drag) the scene, the badge and the tab bar follow that
 * step's weather. Outside the Journey the provider is idle and every screen
 * looks as before. A trip with no known place has no weather either.
 */
export const tripWeatherKey = (tripId: string) => ['trip', tripId, 'weather'] as const;

export const fetchTripWeather = (tripId: string, sessionToken: string) =>
  cloud<TripWeatherAnswer>('tripWeather', { tripId }, sessionToken);

/** The trip's weather, refreshed every half hour while open; the last answer stays on poor signal. */
export function useTripWeather(tripId: string, enabled = true) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: tripWeatherKey(tripId),
    queryFn: () => fetchTripWeather(tripId, sessionToken),
    enabled,
    gcTime: KEPT_GC_TIME,
    staleTime: 15 * 60_000,
    refetchInterval: 30 * 60_000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
}

/** How long the focus must stay put before the scene follows (the path's settle and glide). */
const SETTLE_MS = 450;

export interface WeatherSceneValue {
  /** On My Trip, with a place to have weather for. */
  active: boolean;
  /** The scene's state: the focused step's weather, or a calm guess while it loads. */
  state: SceneState | null;
  /** The focused step's weather once known (the hourly sheet); null while loading. */
  weather: StepWeather | null;
  /** What the badge shows: the step's weather, or the development override; null while loading. */
  badge: SceneState | null;
  /** The focused step, for the badge's name and the hourly sheet. */
  step: TimelineActivity | null;
  plateSrc: string | null;
  coverSrc: string | null;
  answer: TripWeatherAnswer | undefined;
  /** The Journey says which step is in focus. */
  publish: (activityId: string | null) => void;
  /** Any step's weather (the pill on its card), straight away. */
  weatherFor: (activity: TimelineActivity) => StepWeather | null;
  trip: TripInfo | null;
}

const Context = createContext<WeatherSceneValue | null>(null);

export function useWeatherScene(): WeatherSceneValue | null {
  return useContext(Context);
}

export function WeatherSceneProvider({
  tripId,
  children,
}: {
  tripId: string;
  children: ReactNode;
}) {
  const segment = useTripSegment();
  // The simple view keeps a still, plain My Trip (docs/plans/quiet-helpers.md, section 6).
  const [simple] = useSimpleView();
  const onJourney = segment === null && !simple;
  const search = useSearchParams();
  const now = useNow({ updateInterval: 5 * 60_000 });
  const { data: timeline } = useTimeline(tripId);
  const trip = timeline?.trip;
  const destination = trip?.destinationGeo ?? null;
  const anyPlace =
    Boolean(destination) || Boolean(timeline?.activities.some((a) => a.location?.geo));
  const { data: answer } = useTripWeather(tripId, onJourney && anyPlace);

  const [published, setPublished] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  useEffect(() => {
    const handle = window.setTimeout(() => setFocusedId(published), SETTLE_MS);
    return () => window.clearTimeout(handle);
  }, [published]);
  const publish = useCallback((id: string | null) => setPublished(id), []);

  const geoOf = useCallback((a: TimelineActivity): GeoPoint | null => a.location?.geo ?? null, []);
  const weatherFor = useCallback(
    (activity: TimelineActivity) =>
      trip
        ? stepWeather(
            answer,
            {
              startAt: activity.startAt,
              endAt: activity.endAt,
              allDay: activity.allDay,
              geo: geoOf(activity),
            },
            destination,
            trip.timeZone,
            now,
          )
        : null,
    [answer, destination, geoOf, now, trip],
  );

  const step = timeline?.activities.find((a) => a.id === focusedId) ?? null;
  const weather = step ? weatherFor(step) : null;
  const override = isDev ? parseWeatherOverride(search) : null;
  const active =
    onJourney && Boolean(trip) && (anyPlace || Boolean(override)) && answer?.enabled !== false;

  // While the weather loads: a calm sky for the season and the hour, so the scene is there at once.
  const calm = useMemo((): SceneState | null => {
    const place = destination ?? timeline?.activities.find((a) => a.location?.geo)?.location?.geo;
    if (!trip || !place) return null;
    const at = step ? new Date(step.startAt) : now;
    const light = lightAt(at, place);
    const season = seasonAt(at, trip.timeZone, place.lat);
    return {
      condition: 'partly-cloudy',
      light,
      season,
      intensity: null,
      glow: false,
      windMs: 3,
      leanDeg: windLeanDeg(3),
      tempC: 0,
      source: 'forecast',
      plate: plateFor({ condition: 'partly-cloudy', light, season }),
    };
  }, [destination, now, step, timeline?.activities, trip]);

  const state = override ?? weather?.state ?? calm;
  const plates = useFileUrls('SceneSet', active ? trip?.sceneSetId : null, 'full');
  const cover = useFileUrls('Trip', active && trip?.cover ? trip.id : null, 'full');
  const plateSrc = state ? (plates.data?.find((f) => f.slot === state.plate)?.url ?? null) : null;

  const value: WeatherSceneValue = {
    active,
    state: active ? state : null,
    weather: override ? null : weather,
    badge: active ? (override ?? weather?.state ?? null) : null,
    step,
    plateSrc,
    coverSrc: cover.data?.[0]?.url ?? null,
    answer,
    publish,
    weatherFor,
    trip: trip ?? null,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
