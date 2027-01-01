'use client';

import { useQueries } from '@tanstack/react-query';
import { useFormatter, useLocale } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
  pickText,
  plateFor,
  seasonAt,
  utcToZonedDate,
  type BookDay,
  type ScenePlate,
  playlistOf,
  type Playlist,
  type TripBook,
} from '@trip-organizer/shared';
import { useMapSources } from '@/components/map/mapSources';
import { geoOf, legsOf, linesOf, routesQuery } from '@/components/map/routes';
import { useTripWeather } from '@/components/weather/WeatherSceneProvider';
import { drawMaps, type MapJob, type MapPicture, type MapPictureSize } from '@/lib/book/mapPicture';
import { useFileUrls } from '@/lib/files/urls';
import { useSongs, type SongItem } from '@/lib/parse/company';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { stepWeather } from '@/lib/weather/stepWeather';

/** One day, ready for paper or screen. */
export interface BookSpread extends BookDay {
  /** 1 for the first day. */
  n: number;
  steps: { id: string; n: number | null; activity: TimelineActivity }[];
  /** The day as the trip's painted scenes show it. */
  plateUrl: string | null;
}
export interface BookData {
  title: string;
  dates: string;
  place: string | null;
  /** First names of everyone on the trip. */
  names: string[];
  spreads: BookSpread[];
  /** The trip's own picture for the cover: its photo, else its city on the first day. */
  coverUrl: string | null;
  coverIsPlate: boolean;
  /** The cover's address is still asked for. */
  coverWaiting: boolean;
  /** The most loved songs of the soundtrack, and its playlist's link. */
  songs: SongItem[];
  playlist: Playlist | null;
  jobs: MapJob[];
  /** Every way between stops is known, or known not to be. */
  jobsReady: boolean;
}

/** As many songs as stand on one page. */
const SONGS = 24;

/** The whole way, as a job among the days'. */
export const WHOLE = 'whole';

/** Everything the book shows, from the plan, the weather, the painted scenes and the server's choice. */
export function useBookData(timeline: Timeline, book: TripBook): BookData {
  const locale = useLocale();
  const format = useFormatter();
  const { sessionToken } = useParseSession();
  const { trip } = timeline;
  const tz = trip.timeZone;
  const { data: weather } = useTripWeather(trip.id);
  const plates = useFileUrls('SceneSet', trip.sceneSetId, 'full');
  const { data: songs } = useSongs(trip.id);
  const cover = useFileUrls('Trip', trip.cover ? trip.id : null, 'full');

  const days = useMemo(() => {
    const steps = timeline.activities
      .filter((a) => a.status !== 'cancelled')
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    return book.days.map((day) => {
      const own = steps.filter((a) => utcToZonedDate(new Date(a.startAt), tz) === day.date);
      let n = 0;
      return {
        day,
        // Only what is on the map has a number: it is the mark's.
        steps: own.map((activity) => ({
          id: activity.id,
          n: geoOf(activity) ? ++n : null,
          activity,
        })),
        legs: legsOf(own),
      };
    });
  }, [timeline.activities, book.days, tz]);

  const routes = useQueries({
    queries: days.map(({ legs }) => routesQuery(trip.id, legs, sessionToken)),
  });
  const jobsReady = routes.every((r, i) => !days[i]!.legs.length || !r.isPending);
  const routed = routes.map((r) => r.data?.legs);

  const files = plates.data;
  const plate = (slot: ScenePlate | undefined) => files?.find((f) => f.slot === slot)?.url ?? null;
  /** The place on a fine day of the season: for the cover, and where a scene is not painted yet. */
  const fine = (date: string) =>
    plate(
      plateFor({
        condition: 'clear',
        light: 'day',
        season: seasonAt(new Date(`${date}T12:00:00Z`), tz, trip.destinationGeo?.lat ?? 0),
      }),
    ) ??
    files?.[0]?.url ??
    null;
  const plateOf = (steps: { activity: TimelineActivity }[], date: string) => {
    // The step in the middle of the day stands for it.
    const step = steps[Math.floor(steps.length / 2)]?.activity;
    const known = step
      ? stepWeather(
          weather,
          { startAt: step.startAt, endAt: step.endAt, allDay: step.allDay, geo: geoOf(step) },
          trip.destinationGeo,
          tz,
          new Date(),
        )
      : null;
    return plate(known?.state.plate) ?? fine(date);
  };

  const spreads: BookSpread[] = days.map(({ day, steps }, i) => ({
    ...day,
    n: i + 1,
    steps,
    plateUrl: plateOf(steps, day.date),
  }));
  const jobs: MapJob[] = days
    .map(({ day, steps, legs }, i) => ({
      id: day.date,
      stops: steps.flatMap(({ n, activity }) => (n ? [{ n, geo: geoOf(activity)! }] : [])),
      lines: linesOf(legs, routed[i]),
    }))
    .filter((job) => job.stops.length);
  // On the whole way, a stop's number is its day.
  if (jobs.length)
    jobs.push({
      id: WHOLE,
      stops: days.flatMap(({ steps }, i) =>
        steps.flatMap(({ n, activity }) => (n ? [{ n: i + 1, geo: geoOf(activity)! }] : [])),
      ),
      lines: jobs.flatMap((j) => j.lines),
    });

  const coverFile = cover.data?.[0]?.url ?? null;
  return {
    title: pickText(trip.title, locale),
    dates: format.dateTimeRange(new Date(trip.startDate), new Date(trip.endDate), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: tz,
    }),
    place: trip.destination,
    names: timeline.roster
      .filter((m) => m.rsvp !== 'no')
      .map((m) => m.displayName.split(' ')[0]!)
      .sort((a, b) => a.localeCompare(b, locale)),
    spreads,
    coverUrl: coverFile ?? (book.days[0] ? fine(book.days[0].date) : null),
    coverIsPlate: !coverFile,
    coverWaiting:
      (Boolean(trip.cover) && cover.isPending) || (Boolean(trip.sceneSetId) && plates.isPending),
    songs: songs?.slice(0, SONGS) ?? [],
    playlist: trip.playlist ? playlistOf(trip.playlist) : null,
    jobs,
    jobsReady,
  };
}

/**
 * Pictures of the jobs' maps, one after the other; again when what is on them
 * changes. `done` once each is there or could not be drawn.
 */
export function useMapPictures(
  jobs: MapJob[],
  size: MapPictureSize,
  { enabled, lineColour }: { enabled: boolean; lineColour: string },
): { pictures: Record<string, MapPicture>; done: boolean } {
  const sources = useMapSources();
  const key = JSON.stringify([
    size,
    lineColour,
    jobs.map((j) => [j.id, j.stops, j.lines.map((l) => [l.kind, l.points.length, l.points[0]])]),
  ]);
  const [state, setState] = useState<{
    key: string;
    pictures: Record<string, MapPicture>;
    done: boolean;
  }>({ key: '', pictures: {}, done: false });
  useEffect(() => {
    if (!enabled) return;
    const stop = new AbortController();
    const made: string[] = [];
    const add = (id: string, picture: MapPicture) => {
      made.push(picture.src);
      if (!stop.signal.aborted)
        setState((s) => ({
          key,
          pictures: { ...(s.key === key ? s.pictures : {}), [id]: picture },
          done: false,
        }));
    };
    const finish = () => {
      if (!stop.signal.aborted)
        setState((s) => ({ key, pictures: s.key === key ? s.pictures : {}, done: true }));
    };
    // A phone that cannot draw maps has a book without them.
    void drawMaps(jobs, size, { sources, lineColour }, add, stop.signal).then(finish, finish);
    return () => {
      stop.abort();
      made.forEach((src) => URL.revokeObjectURL(src));
    };
    // `key` stands for the jobs, the size and the colour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  return state.key === key
    ? { pictures: state.pictures, done: state.done }
    : { pictures: {}, done: false };
}
