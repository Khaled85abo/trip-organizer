'use client';

import { useNow } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { countryInfo, countryOfTimeZone } from '@trip-organizer/shared';
import { useTripWeather } from '@/components/weather/WeatherSceneProvider';
import { buildPackingList, type StepWeatherLite } from '@/lib/packing/rules';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { buildPoints } from '@/lib/trip/points';
import { stepWeather } from '@/lib/weather/stepWeather';

/**
 * What the day's card, today's picture and the packing list share: the
 * Journey's points, the weather at each step, the destination's country and
 * the packing list worked out from them. All on the phone.
 */
export function useDayData(timeline: Timeline) {
  const now = useNow({ updateInterval: 60_000 });
  const { data: weather } = useTripWeather(timeline.trip.id);
  const tz = timeline.trip.timeZone;
  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const weatherAt = useCallback(
    (a: TimelineActivity): StepWeatherLite | null => {
      const w = stepWeather(
        weather,
        { startAt: a.startAt, endAt: a.endAt, allDay: a.allDay, geo: a.location?.geo ?? null },
        timeline.trip.destinationGeo,
        tz,
        now,
      );
      return w ? { tempC: w.hour.tempC, condition: w.hour.condition, isDay: w.hour.isDay } : null;
    },
    [weather, timeline.trip.destinationGeo, tz, now],
  );
  const country = countryInfo(countryOfTimeZone(tz));
  const joined = useMemo(
    () => new Set(points.filter((p) => p.joined).map((p) => p.activity.id)),
    [points],
  );
  const packing = useMemo(
    () =>
      buildPackingList({
        activities: timeline.activities,
        joined: (a) => joined.has(a.id),
        weatherAt,
        profile: timeline.profile,
        country,
        timeZone: tz,
      }),
    [timeline.activities, timeline.profile, joined, weatherAt, country, tz],
  );
  return { now, points, weatherAt, packing, country };
}
