'use client';

import { useQuery } from '@tanstack/react-query';
import { useNow } from 'next-intl';
import {
  auroraPossible,
  auroraTonight,
  placeKey,
  utcToZonedDate,
  type AuroraForecast,
  type AuroraTonight,
} from '@trip-organizer/shared';
import { useTripWeather } from '@/components/weather/WeatherSceneProvider';
import { cloud } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { awayAt, eveningOf, placeTonight } from './tonight';

/** From the early afternoon, when an evening is planned. */
const FROM_HOUR = 14;

/**
 * Tonight's chance of northern lights where the group is
 * (docs/plans/close-at-hand.md, section 7). Only trips far enough north or
 * south ask for the forecast at all, and what is asked says nothing about them.
 */
export function useTonightSky(timeline: Timeline, points: Point[]): AuroraTonight | null {
  const now = useNow({ updateInterval: 60_000 });
  const { sessionToken } = useParseSession();
  const { trip } = timeline;
  const { day, hour } = eveningOf(now, trip.timeZone);
  const local = (iso: string) => utcToZonedDate(new Date(iso), trip.timeZone);
  const during = day >= local(trip.startDate) && day <= local(trip.endDate);
  const place = during && hour >= FROM_HOUR ? placeTonight(points, trip.destinationGeo, day) : null;
  const possible = Boolean(place && auroraPossible(place, now));
  const { data: weather } = useTripWeather(trip.id, possible);
  const { data: forecast } = useQuery({
    queryKey: ['auroraForecast'],
    enabled: possible && Boolean(sessionToken),
    staleTime: 60 * 60_000,
    queryFn: () => cloud<AuroraForecast>('auroraForecast', {}, sessionToken),
  });
  if (!place || !possible || !forecast) return null;
  const key = placeKey(place);
  const sky = auroraTonight({
    place,
    slots: forecast.slots,
    hours: weather?.places.find((p) => p.key === key)?.days.flatMap((d) => d.hours) ?? [],
    now,
  });
  return sky && awayAt(points, day, local(trip.endDate), sky.from) ? sky : null;
}
