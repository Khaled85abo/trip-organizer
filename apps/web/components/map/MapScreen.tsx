'use client';

import {
  ChevronRight,
  Clock,
  Footprints,
  Heart,
  LifeBuoy,
  LocateFixed,
  MapPinned,
  MapPinOff,
  Navigation,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  curveBetween,
  distanceMeters,
  isGuideRole,
  legModeFor,
  pickText,
  transportConfigSchema,
  utcToZonedDate,
  type GeoPoint,
  type LegMode,
  type RoutedLeg,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { GuideHelpList, HelpSheet, useHelpActions } from '@/components/help/Help';
import {
  ShareLocationSheet,
  useAudienceText,
  useEndShare,
  useMyShare,
} from '@/components/location/LocationSharing';
import { HeartPin, PinSheet } from '@/components/moments/MapPins';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { KEPT_GC_TIME } from '@/lib/offline/keep';
import { cloud } from '@/lib/parse/cloud';
import { directionsUrl, isSharing, useHelpRequests, type HelpItem } from '@/lib/parse/help';
import { isLive, useLocationShares } from '@/lib/parse/locationShares';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import { useMapPins } from '@/lib/parse/sharedMoments';
import { useTimeline, type TimelineActivity } from '@/lib/parse/timeline';
import { focusAmong, useTripFocus } from '@/lib/trip/focus';
import { buildPoints, initialFocus, type Point } from '@/lib/trip/points';
import { loadMap } from './loadMap';
import {
  TripMap,
  type MapHalo,
  type MapLine,
  type MapMarker,
  type MapPadding,
  type MapView,
} from './TripMap';

/** Where an activity is on the map: its place, or for a transfer where it leaves from. */
export function geoOf(activity: TimelineActivity): GeoPoint | null {
  if (activity.location?.geo) return activity.location.geo;
  if (activity.type === 'transport') {
    const c = transportConfigSchema.safeParse(activity.config);
    return c.success ? (c.data.from?.geo ?? c.data.to?.geo ?? null) : null;
  }
  return null;
}

/** A transfer's line, from where it leaves to where it arrives, when both are on the map. */
export function transferOf(activity: TimelineActivity): GeoPoint[] | null {
  if (activity.type !== 'transport') return null;
  const c = transportConfigSchema.safeParse(activity.config);
  const from = c.success ? (c.data.from?.geo ?? activity.location?.geo) : undefined;
  const to = c.success ? c.data.to?.geo : undefined;
  return from && to ? [from, to] : null;
}

interface Leg {
  id: string;
  from: GeoPoint;
  to: GeoPoint;
  by: LegMode;
  kind: MapLine['kind'];
}

/**
 * The legs of a day, in order: from where one stop ends to where the next
 * begins on foot, and within a transfer from where it leaves to where it
 * arrives, by its mode.
 */
export function legsOf(activities: TimelineActivity[]): Leg[] {
  const legs: Leg[] = [];
  let previous: { id: string; end: GeoPoint } | null = null;
  for (const activity of activities) {
    const at = geoOf(activity);
    if (!at) continue;
    const transfer = transferOf(activity);
    const begin = transfer?.[0] ?? at;
    if (previous)
      legs.push({
        id: `walk-${previous.id}-${activity.id}`,
        from: previous.end,
        to: begin,
        by: 'walk',
        kind: 'route',
      });
    if (transfer) {
      const mode = transportConfigSchema.safeParse(activity.config);
      legs.push({
        id: `transfer-${activity.id}`,
        from: transfer[0]!,
        to: transfer[1]!,
        by: mode.success ? legModeFor(mode.data.mode) : 'walk',
        kind: 'transfer',
      });
    }
    previous = { id: activity.id, end: transfer?.[1] ?? at };
  }
  return legs;
}

/** About how long a walk takes: 80 m a minute, plus a little for streets that do not go straight. */
export function walk(from: GeoPoint, to: GeoPoint) {
  const metres = distanceMeters(from, to);
  return { metres, minutes: Math.max(1, Math.round((metres * 1.3) / 80)) };
}

/** Room the map keeps clear for the day tabs above and the stop cards below. */
const PADDING: MapPadding = { top: 84, bottom: 300, left: 56, right: 64 };

/**
 * The Map tab, after design/'s Map screen ("Pastel Stockholm Travel App
 * Mockup"): the trip's stops as glossy activity bubbles on a pastel map,
 * joined by the day's route, opening on the day and step in view on My Trip
 * (lib/trip/focus), or else on the next step, with its card. The
 * cards along the bottom are the day's stops in order: swipe them and the map
 * follows, tap a bubble and its card comes in. Members ask a guide for help
 * from here; organizers and group guides see who asked, and where they are.
 */
export function MapScreen({ tripId }: { tripId: string }) {
  const t = useTranslations('map');
  const th = useTranslations('help');
  const tm = useTranslations('modules');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 });
  const params = useSearchParams();
  const reduced = useReducedMotionPreference();
  const { data: timeline } = useTimeline(tripId);
  const { data: requests = [] } = useHelpRequests(tripId);
  const help = useHelpActions(tripId);
  const tl = useTranslations('location');
  const to = useTranslations('ourMap');
  const { data: shares = [] } = useLocationShares(tripId);
  const myShare = useMyShare(tripId);
  // Our map: the places members put here for each other, small among the day's stops.
  const { data: pins = [] } = useMapPins(tripId);
  const [openPin, setOpenPin] = useState<string | null>(null);
  const audienceText = useAudienceText(tripId);
  const endShare = useEndShare(tripId);
  // The map's code loads beside the trip's data, not after it. TripMap says so if it fails.
  useEffect(() => void loadMap().catch(() => undefined), []);
  const frame = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const dayTabs = useRef<HTMLDivElement>(null);
  /** Whether the row of days has been placed once: the first time it jumps, then it glides. */
  const dayTabsPlaced = useRef(false);
  /** The day whose cards are placed: another day's jump into place, the same day's glide. */
  const railDay = useRef<string | null>(null);
  /** Where the cards went by themselves: stopping there is not the member's choice. */
  const railTarget = useRef<number | null>(null);
  /** The stop picked by swiping the cards: they are in place already. */
  const swipedTo = useRef<string | null>(null);
  const railTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Counts camera moves, so each new view has a key of its own. */
  const moves = useRef(0);

  const [askOpen, setAskOpen] = useState(params.get('ask') === '1');
  const [shareOpen, setShareOpen] = useState(params.get('share') === '1');
  const [sharersOpen, setSharersOpen] = useState(false);
  const [requestsOpen, setRequestsOpen] = useState(false);
  const [me, setMe] = useState<{ geo: GeoPoint; accuracy: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [picked, setPicked] = useState<{ day?: string; stop?: string | null; view?: MapView }>({});
  const loaded = Boolean(timeline);

  // The map fills the screen down to its bottom edge, under the tab bar.
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => {
      const top = el.getBoundingClientRect().top + window.scrollY;
      el.style.height = `${Math.max(480, window.innerHeight - top)}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [loaded]);

  const tz = timeline?.trip.timeZone ?? 'UTC';
  const today = utcToZonedDate(now, tz);
  const points = useMemo(() => (timeline ? buildPoints(timeline, now) : []), [timeline, now]);
  const days = useMemo(() => [...new Set(points.map((p) => p.day))], [points]);
  // The member's next step: what runs now, or comes next (the Journey's rule).
  const next = points[initialFocus(points, today)];
  // The day (and step) in view on My Trip, or last picked here: the map opens on it.
  const shared = useTripFocus();
  const remembered = focusAmong(shared, days);
  const day = picked.day ?? remembered?.day ?? next?.day ?? days[0] ?? null;
  const dayPoints = useMemo(
    () => points.filter((p) => p.day === day && p.activity.status !== 'cancelled'),
    [points, day],
  );
  const located = useMemo(() => dayPoints.filter((p) => geoOf(p.activity)), [dayPoints]);
  const rememberedStop =
    remembered?.day === day ? dayPoints.find((p) => p.activity.id === remembered.stop) : undefined;
  const naturalStop =
    (
      rememberedStop ??
      (next && dayPoints.includes(next)
        ? next
        : (dayPoints.find((p) => p.phase !== 'past') ?? dayPoints[0]))
    )?.activity.id ?? null;
  const selected = picked.stop === undefined ? naturalStop : picked.stop;
  const selectedPoint = dayPoints.find((p) => p.activity.id === selected) ?? null;
  const selectedGeo = selectedPoint ? geoOf(selectedPoint.activity) : null;
  const guide = Boolean(timeline && isGuideRole(timeline.me.role));
  const helpTarget = params.get('help');
  const openRequests = useMemo(() => requests.filter((r) => r.status === 'open'), [requests]);
  const people = useMemo(
    () => (guide ? openRequests.filter((r) => r.location) : []),
    [guide, openRequests],
  );
  const target = people.find((r) => r.id === helpTarget);
  const mine = openRequests.filter((r) => r.memberId === timeline?.me.memberId);
  // Members who share where they are with this member (as a guide, as one of everyone, or by name).
  const sharers = useMemo(
    () => shares.filter((s) => s.memberId !== timeline?.me.memberId && isLive(s, now)),
    [shares, timeline, now],
  );
  const personTarget = sharers.find((s) => s.id === params.get('person'));

  // Where the camera starts: a member who asked for help (from the guide's
  // notification), else the next step, else the whole day.
  const firstView: MapView = target?.location
    ? { key: `person:${target.id}`, center: target.location, zoom: 15 }
    : personTarget
      ? { key: `share:${personTarget.id}`, center: personTarget.location, zoom: 15 }
      : selectedGeo
        ? { key: `stop:${selected}`, center: selectedGeo, zoom: 14.5 }
        : { key: `day:${day}`, fit: located.map((p) => geoOf(p.activity)!) };
  const view = picked.view ?? firstView;

  // The day on show stays in sight in the row of days, centred: the map may open on Day 9 of 14.
  useEffect(() => {
    const list = dayTabs.current;
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!list || !tab) return;
    const offset = tab.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({
      left: list.scrollLeft + offset - (list.clientWidth - tab.offsetWidth) / 2,
      behavior: dayTabsPlaced.current && !reduced ? 'smooth' : 'instant',
    });
    dayTabsPlaced.current = true;
  }, [day, days.length, reduced]);

  // The card in view is the stop's in focus, however it got there: the map opening in the middle of
  // the day, a day or a bubble tapped, or the time moving on to the next step.
  const selectedAt = dayPoints.findIndex((p) => p.activity.id === selected);
  useLayoutEffect(() => {
    const el = rail.current;
    const card = el?.children[selectedAt] as HTMLElement | undefined;
    if (!el || !card) return;
    const glide = railDay.current === day && !reduced;
    railDay.current = day;
    const swiped = swipedTo.current === selected;
    swipedTo.current = null;
    if (swiped) return;
    // As far as the row goes: its ends cannot come to the middle. Right to left it counts down from 0.
    const end = el.scrollWidth - el.clientWidth;
    const [low, high] = getComputedStyle(el).direction === 'rtl' ? [-end, 0] : [0, end];
    const middle = card.offsetLeft - (el.clientWidth - card.clientWidth) / 2;
    const left = Math.min(high, Math.max(low, middle));
    if (Math.abs(left - el.scrollLeft) < 2) return;
    railTarget.current = left;
    el.scrollTo({ left, behavior: glide ? 'smooth' : 'instant' });
  }, [day, selected, selectedAt, reduced]);

  /** Brings a stop into focus: the map flies there, and its card comes into view. */
  const selectStop = (id: string) => {
    const point = dayPoints.find((p) => p.activity.id === id);
    const geo = point ? geoOf(point.activity) : null;
    setPicked((s) => ({
      ...s,
      stop: id,
      ...(geo ? { view: { key: `stop:${id}:${++moves.current}`, center: geo } } : {}),
    }));
    // My Trip opens where the map was left.
    if (day) shared?.setFocus({ day, stop: id });
  };

  const time = (p: Point) =>
    p.activity.allDay
      ? t('allDay')
      : p.activity.endAt
        ? format.dateTimeRange(new Date(p.activity.startAt), new Date(p.activity.endAt), {
            hour: 'numeric',
            minute: '2-digit',
            timeZone: tz,
          })
        : format.dateTime(new Date(p.activity.startAt), {
            hour: 'numeric',
            minute: '2-digit',
            timeZone: tz,
          });

  const markers: MapMarker[] = dayPoints.flatMap((p, i) => {
    const geo = geoOf(p.activity);
    if (!geo) return [];
    const isSelected = p.activity.id === selected;
    const title = pickText(p.activity.title, locale);
    return [
      {
        id: p.activity.id,
        geo,
        z: isSelected ? 30 : p.phase === 'past' ? 1 : 10,
        node: (
          <StopBubble
            point={p}
            order={i + 1}
            selected={isSelected}
            caption={`${time(p)} · ${title}`}
            label={t('stopLabel', { n: i + 1, title })}
            onSelect={() => selectStop(p.activity.id)}
          />
        ),
      },
    ];
  });
  for (const p of pins)
    markers.push({
      id: `pin:${p.id}`,
      geo: p.geo,
      z: 5,
      node: <HeartPin label={p.text} onSelect={() => setOpenPin(p.id)} />,
    });
  for (const r of people)
    markers.push({
      id: `person:${r.id}`,
      geo: r.location!,
      z: 40,
      node: <PersonBubble name={r.name} live={isSharing(r, now)} />,
    });
  for (const s of sharers)
    markers.push({
      id: `share:${s.id}`,
      geo: s.location,
      z: 35,
      node: <PersonBubble name={s.name} live tone="friend" />,
    });
  if (me) markers.push({ id: 'me', geo: me.geo, z: 50, node: <MeDot label={t('you')} /> });

  // The way between stops, as people travel it: a walk from one stop to the
  // next, and each transfer by its own mode (the server follows streets,
  // roads and ferry lines; trains and flights are drawn as curves).
  const legs = useMemo(() => legsOf(located.map((p) => p.activity)), [located]);
  const legKey = legs
    .map(
      (l) =>
        `${l.by}:${l.from.lat.toFixed(5)},${l.from.lng.toFixed(5)}>${l.to.lat.toFixed(5)},${l.to.lng.toFixed(5)}`,
    )
    .join('|');
  const { sessionToken } = useParseSession();
  const routed = useQuery({
    queryKey: ['trip', tripId, 'routes', legKey],
    enabled: legs.length > 0,
    staleTime: Infinity,
    // The route lines stay on the map offline (lib/offline/keep.ts).
    gcTime: KEPT_GC_TIME,
    retry: 1,
    queryFn: () =>
      cloud<{ legs: RoutedLeg[] }>(
        'tripRoutes',
        { tripId, legs: legs.map(({ from, to, by }) => ({ from, to, by })) },
        sessionToken,
      ),
  });
  const lines: MapLine[] = useMemo(() => {
    // Until the routes are in, draw nothing rather than ruler lines that then jump.
    if (routed.isPending && legs.length) return [];
    return legs.map((leg, i) => {
      const points = routed.data?.legs[i]?.points ?? curveBetween(leg.from, leg.to);
      return { id: leg.id, kind: leg.kind, points: points.map(([lng, lat]) => ({ lat, lng })) };
    });
  }, [legs, routed.data, routed.isPending]);
  const halos: MapHalo[] = useMemo(
    () => [
      ...people
        .filter((r) => (r.location?.accuracy ?? 0) > 15)
        .map((r) => ({ id: r.id, geo: r.location!, metres: r.location!.accuracy! })),
      ...(me && me.accuracy > 15 ? [{ id: 'me', geo: me.geo, metres: me.accuracy }] : []),
    ],
    [people, me],
  );

  if (!timeline) {
    return (
      <div role="status" aria-busy="true" aria-label={t('loading')}>
        <Skeleton className="h-[70vh] rounded-[2rem]" />
      </div>
    );
  }

  const pickDay = (d: string) => {
    const pts = points.filter((p) => p.day === d && p.activity.status !== 'cancelled');
    const geos = pts.flatMap((p) => {
      const g = geoOf(p.activity);
      return g ? [g] : [];
    });
    const first =
      (d === next?.day ? next : (pts.find((p) => p.phase !== 'past') ?? pts[0]))?.activity.id ??
      null;
    setPicked({ day: d, stop: first, view: { key: `day:${d}:${++moves.current}`, fit: geos } });
    shared?.setFocus({ day: d, stop: first });
  };

  /** The card most in view becomes the selected stop, once the member lets go. */
  const onRailScroll = () => {
    const el = rail.current;
    if (!el) return;
    if (railTimer.current) clearTimeout(railTimer.current);
    railTimer.current = setTimeout(() => {
      if (railTarget.current !== null && Math.abs(el.scrollLeft - railTarget.current) < 2) return;
      const middle = el.scrollLeft + el.clientWidth / 2;
      let best = 0;
      let bestDistance = Infinity;
      [...el.children].forEach((child, i) => {
        const c = child as HTMLElement;
        const distance = Math.abs(c.offsetLeft + c.clientWidth / 2 - middle);
        if (distance < bestDistance) {
          best = i;
          bestDistance = distance;
        }
      });
      const id = dayPoints[best]?.activity.id;
      if (id && id !== selected) {
        railTarget.current = null;
        swipedTo.current = id;
        selectStop(id);
      }
    }, 140);
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const geo = { lat: p.coords.latitude, lng: p.coords.longitude };
        setMe({ geo, accuracy: Math.round(p.coords.accuracy) });
        setLocating(false);
        setPicked((s) => ({
          ...s,
          view: {
            key: `me:${++moves.current}`,
            ...(selectedGeo ? { fit: [geo, selectedGeo] } : { center: geo, zoom: 15 }),
          },
        }));
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  };

  const showRequest = (r: HelpItem) => {
    setRequestsOpen(false);
    if (r.location)
      setPicked((s) => ({
        ...s,
        view: { key: `person:${r.id}:${++moves.current}`, center: r.location!, zoom: 16 },
      }));
  };
  const dayLabel = (d: string, n: number) =>
    `${t('day', { n })} · ${format.dateTime(new Date(`${d}T12:00:00Z`), { weekday: 'short', timeZone: 'UTC' })}`;
  const activityTitle = (id: string) => {
    const a = timeline.activities.find((x) => x.id === id);
    return a ? pickText(a.title, locale) : null;
  };
  const sharingMine = mine.find((r) => isSharing(r, now));
  const shownPin = pins.find((p) => p.id === openPin);

  return (
    <div className="-mb-36 flex flex-col">
      <h1 className="sr-only">{t('title')}</h1>
      <div ref={frame} className="relative -mx-4 sm:mx-0">
        <TripMap
          label={t('mapLabel', { day: day ? dayLabel(day, days.indexOf(day) + 1) : '' })}
          markers={markers}
          lines={lines}
          halos={halos}
          view={view}
          padding={PADDING}
          className="size-full rounded-t-[2rem] shadow-raised sm:rounded-[2rem]"
        >
          {/* Top: the days, and the round buttons of the mock-up. */}
          <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
              {days.length > 1 ? (
                <div
                  ref={dayTabs}
                  role="tablist"
                  aria-label={t('days')}
                  className="pointer-events-auto flex max-w-full gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none]"
                >
                  {days.map((d, i) => (
                    <button
                      key={d}
                      type="button"
                      role="tab"
                      aria-selected={d === day}
                      onClick={() => pickDay(d)}
                      className={cx(
                        'shrink-0 rounded-pill px-3.5 py-2 text-sm font-bold shadow-card transition-colors',
                        d === day ? 'bg-primary text-on-primary' : 'glass text-text',
                      )}
                    >
                      {dayLabel(d, i + 1)}
                      {d === today ? <span className="sr-only"> ({t('today')})</span> : null}
                    </button>
                  ))}
                </div>
              ) : null}
              {guide && openRequests.length ? (
                <button
                  type="button"
                  onClick={() => setRequestsOpen(true)}
                  className="pointer-events-auto flex items-center gap-2 rounded-pill bg-accent py-1.5 ps-2 pe-3.5 text-sm font-bold text-on-accent shadow-raised"
                >
                  <LifeBuoy aria-hidden className="size-5" />
                  {th('requests', { count: openRequests.length })}
                </button>
              ) : null}
              {myShare ? (
                <div
                  role="status"
                  className="glass pointer-events-auto flex max-w-full items-center gap-2 rounded-pill py-1.5 ps-3 pe-1.5 text-sm font-semibold text-text shadow-card"
                >
                  <span aria-hidden className="relative grid size-2.5 place-items-center">
                    <span className="absolute size-2.5 animate-ping rounded-pill bg-primary/50 motion-reduce:animate-none" />
                    <span className="size-2 rounded-pill bg-primary" />
                  </span>
                  <span className="min-w-0 truncate">
                    {tl('sharingBar', {
                      who: audienceText(myShare.audience),
                      until: format.dateTime(new Date(myShare.sharingUntil), {
                        hour: 'numeric',
                        minute: '2-digit',
                      }),
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => void endShare(myShare)}
                    className="flex shrink-0 items-center gap-1 rounded-pill bg-surface-raised px-2.5 py-1 text-xs font-bold text-primary ring-1 ring-inset ring-border"
                  >
                    <X aria-hidden className="size-3.5" />
                    {tl('stop')}
                  </button>
                </div>
              ) : null}
              {sharers.length ? (
                <button
                  type="button"
                  onClick={() => setSharersOpen(true)}
                  className="glass pointer-events-auto flex items-center gap-2 rounded-pill py-1.5 ps-1.5 pe-3.5 text-sm font-bold text-text shadow-card"
                >
                  <span className="flex -space-x-2 rtl:space-x-reverse">
                    {sharers.slice(0, 3).map((s) => (
                      <span
                        key={s.id}
                        aria-hidden
                        className="grid size-7 place-items-center rounded-pill bg-primary text-[0.6875rem] font-extrabold text-on-primary ring-2 ring-surface-raised"
                      >
                        {initialsOf(s.name)}
                      </span>
                    ))}
                  </span>
                  {tl('sharingWithYou', { count: sharers.length })}
                </button>
              ) : null}
              {mine.length ? (
                <div
                  role="status"
                  className="glass pointer-events-auto flex max-w-full items-center gap-2 rounded-pill py-1.5 ps-3 pe-1.5 text-sm font-semibold text-text shadow-card"
                >
                  {sharingMine ? (
                    <span aria-hidden className="relative grid size-2.5 place-items-center">
                      <span className="absolute size-2.5 animate-ping rounded-pill bg-accent/60 motion-reduce:animate-none" />
                      <span className="size-2 rounded-pill bg-accent" />
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate">
                    {sharingMine?.sharingUntil
                      ? th('sharingUntil', {
                          when: format.dateTime(new Date(sharingMine.sharingUntil), {
                            hour: 'numeric',
                            minute: '2-digit',
                          }),
                        })
                      : th('guidesKnow')}
                  </span>
                  <button
                    type="button"
                    disabled={help.busy}
                    onClick={() =>
                      void (sharingMine
                        ? help.stopSharing(sharingMine.id)
                        : help.resolve(mine[0]!.id))
                    }
                    className="flex shrink-0 items-center gap-1 rounded-pill bg-surface-raised px-2.5 py-1 text-xs font-bold text-primary ring-1 ring-inset ring-border"
                  >
                    <X aria-hidden className="size-3.5" />
                    {sharingMine ? th('stop') : th('fineNow')}
                  </button>
                </div>
              ) : null}
            </div>
            <div className="pointer-events-auto flex flex-col gap-2">
              <button
                type="button"
                onClick={locate}
                aria-label={t('locate')}
                title={t('locate')}
                aria-busy={locating}
                className="glass grid size-11 place-items-center rounded-pill text-primary shadow-card"
              >
                <LocateFixed aria-hidden className={cx('size-5', locating && 'animate-pulse')} />
              </button>
              {timeline.trip.settings.ourMap || pins.length ? (
                <Link
                  href={`/trips/${tripId}/our-map`}
                  aria-label={to('title')}
                  title={to('title')}
                  className="glass grid size-11 place-items-center rounded-pill text-[#E11D48] shadow-card"
                >
                  <Heart aria-hidden className="size-5" />
                </Link>
              ) : null}
              {/* An archived trip is a keepsake: no help or live locations. */}
              {timeline.trip.status !== 'archived' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    aria-label={tl('title')}
                    title={tl('title')}
                    className={cx(
                      'glass grid size-11 place-items-center rounded-pill shadow-card',
                      myShare ? 'text-on-primary !bg-primary' : 'text-primary',
                    )}
                  >
                    <MapPinned aria-hidden className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setAskOpen(true)}
                    aria-label={th('ask')}
                    title={th('ask')}
                    className="glass grid size-11 place-items-center rounded-pill text-accent shadow-card"
                  >
                    <LifeBuoy aria-hidden className="size-5" />
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* Bottom: the day's stops as cards, the selected one in the middle. */}
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(6.25rem+env(safe-area-inset-bottom))]">
            {dayPoints.length ? (
              <ul
                ref={rail}
                aria-label={t('stops')}
                onScroll={onRailScroll}
                className="pointer-events-auto flex snap-x snap-mandatory scroll-px-[6%] gap-2.5 overflow-x-auto px-[6%] pb-2 pt-1 [scrollbar-width:none] sm:scroll-px-6 sm:px-6"
              >
                {dayPoints.map((p, i) => (
                  <li key={p.activity.id} className="w-[88%] max-w-md shrink-0 snap-center">
                    <StopCard
                      point={p}
                      order={i + 1}
                      selected={p.activity.id === selected}
                      tripId={tripId}
                      time={time(p)}
                      kind={tm(`${p.activity.type}.name`)}
                      me={me?.geo ?? null}
                      organizer={timeline.me.isOrganizer}
                      onSelect={() => selectStop(p.activity.id)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="glass pointer-events-auto mx-4 rounded-card p-4 text-center font-semibold text-text shadow-card">
                {t('empty')}
              </p>
            )}
          </div>
        </TripMap>
      </div>

      <HelpSheet tripId={tripId} open={askOpen} onOpenChange={setAskOpen} />
      {shareOpen ? <ShareLocationSheet tripId={tripId} open onOpenChange={setShareOpen} /> : null}
      <Dialog
        open={sharersOpen}
        onOpenChange={setSharersOpen}
        title={tl('sharingWithYou', { count: sharers.length })}
        closeLabel={t('close')}
      >
        <ul className="flex flex-col divide-y divide-border/60">
          {sharers.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span
                aria-hidden
                className="grid size-10 shrink-0 place-items-center rounded-pill bg-primary text-sm font-extrabold text-on-primary"
              >
                {initialsOf(s.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-text">{s.name}</span>
                <span className="block text-sm text-text-muted">
                  {tl('seen', { ago: format.relativeTime(new Date(s.location.at), now) })} ·{' '}
                  {tl('until', {
                    until: format.dateTime(new Date(s.sharingUntil), {
                      hour: 'numeric',
                      minute: '2-digit',
                    }),
                  })}
                </span>
              </span>
              <Button
                variant="secondary"
                onClick={() => {
                  setSharersOpen(false);
                  setPicked((p) => ({
                    ...p,
                    view: { key: `share:${s.id}:${++moves.current}`, center: s.location, zoom: 16 },
                  }));
                }}
              >
                {tl('show')}
              </Button>
              <a
                href={directionsUrl(s.location)}
                target="_blank"
                rel="noreferrer"
                aria-label={tl('directionsTo', { name: s.name })}
                className="grid size-10 place-items-center rounded-pill text-primary ring-1 ring-inset ring-border"
              >
                <Navigation aria-hidden className="size-4" />
              </a>
            </li>
          ))}
        </ul>
      </Dialog>
      {shownPin ? (
        <PinSheet timeline={timeline} pin={shownPin} onClose={() => setOpenPin(null)} />
      ) : null}
      {guide ? (
        <Dialog
          open={requestsOpen}
          onOpenChange={setRequestsOpen}
          title={th('requests', { count: openRequests.length })}
          closeLabel={t('close')}
        >
          <GuideHelpList
            tripId={tripId}
            requests={requests}
            activityTitle={activityTitle}
            onShow={showRequest}
            highlight={helpTarget}
            hideHeading
          />
        </Dialog>
      ) : null}
    </div>
  );
}

/** A stop on the map: the activity's glossy bubble, larger and glowing when it is the one in focus. */
function StopBubble({
  point,
  order,
  selected,
  caption,
  label,
  onSelect,
}: {
  point: Point;
  order: number;
  selected: boolean;
  caption: string;
  label: string;
  onSelect: () => void;
}) {
  const { activity } = point;
  const past = point.phase === 'past';
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      onClick={onSelect}
      className="group flex flex-col items-center rounded-pill outline-none"
    >
      <span
        className={cx(
          'relative block rounded-pill transition-transform duration-300 ease-out group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-focus motion-reduce:transition-none',
          selected ? 'scale-100' : 'scale-[0.72] group-hover:scale-[0.8]',
        )}
      >
        <Bubble
          tone={activityTone(activity)}
          active={selected}
          muted={past && !selected}
          className="size-16"
        >
          <ModuleArt kind={activityArt(activity)} live={selected} />
        </Bubble>
        <span
          aria-hidden
          className="absolute -end-1 -top-1 grid size-6 place-items-center rounded-pill bg-surface-raised text-xs font-extrabold text-primary shadow-card"
        >
          {order}
        </span>
      </span>
      {selected ? (
        <span
          aria-hidden
          className="glass mt-1 max-w-52 truncate rounded-pill px-2.5 py-1 text-xs font-bold text-text shadow-card"
        >
          {caption}
        </span>
      ) : null}
    </button>
  );
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** A member on the map: one who asked for help (warm), or one sharing where they are (blue). */
function PersonBubble({
  name,
  live,
  tone = 'help',
}: {
  name: string;
  live: boolean;
  tone?: 'help' | 'friend';
}) {
  const initials = initialsOf(name);
  return (
    <span className="flex flex-col items-center" role="img" aria-label={name}>
      <span className="relative grid size-12 place-items-center">
        {live ? (
          <span
            aria-hidden
            className={cx(
              'absolute inset-0 animate-ping rounded-pill motion-reduce:animate-none',
              tone === 'friend' ? 'bg-primary/35' : 'bg-accent/40',
            )}
          />
        ) : null}
        <span
          aria-hidden
          className={cx(
            'relative grid size-11 place-items-center rounded-pill text-base font-extrabold shadow-raised ring-[3px] ring-surface-raised',
            tone === 'friend' ? 'bg-primary text-on-primary' : 'bg-accent text-on-accent',
          )}
        >
          {initials}
        </span>
      </span>
      <span
        aria-hidden
        className="glass mt-0.5 rounded-pill px-2 py-0.5 text-xs font-bold text-text shadow-card"
      >
        {name}
      </span>
    </span>
  );
}

/** Where the member is, after they asked ("locate me"). */
function MeDot({ label }: { label: string }) {
  return (
    <span role="img" aria-label={label} className="relative grid size-7 place-items-center">
      <span aria-hidden className="absolute inset-0 rounded-pill bg-primary/25" />
      <span
        aria-hidden
        className="size-4 rounded-pill bg-primary shadow-card ring-[3px] ring-surface-raised"
      />
    </span>
  );
}

/** The frosted card of a stop, as on the mock-up: what, when, how far, and "Get directions". */
function StopCard({
  point,
  order,
  selected,
  tripId,
  time,
  kind,
  me,
  organizer,
  onSelect,
}: {
  point: Point;
  order: number;
  selected: boolean;
  tripId: string;
  time: string;
  kind: string;
  me: GeoPoint | null;
  organizer: boolean;
  onSelect: () => void;
}) {
  const t = useTranslations('map');
  const locale = useLocale();
  const format = useFormatter();
  const { activity } = point;
  const geo = geoOf(activity);
  const title = pickText(activity.title, locale);
  const away = me && geo ? walk(me, geo) : null;
  const distance = away
    ? away.metres < 1000
      ? format.number(Math.round(away.metres / 10) * 10, { style: 'unit', unit: 'meter' })
      : format.number(away.metres / 1000, {
          style: 'unit',
          unit: 'kilometer',
          maximumFractionDigits: 1,
        })
    : null;
  return (
    <article
      aria-current={selected ? 'true' : undefined}
      className={cx(
        'glass flex flex-col gap-3 rounded-card p-3 shadow-raised',
        point.phase === 'past' && 'opacity-80',
      )}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onSelect}
          disabled={!geo}
          aria-label={t('showOnMap', { title })}
          className="shrink-0 rounded-pill outline-none focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Bubble
            tone={activityTone(activity)}
            active={selected && point.phase !== 'past'}
            className="size-14"
          >
            <ModuleArt kind={activityArt(activity)} />
          </Bubble>
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.6875rem] font-bold uppercase tracking-wide text-text-muted">
            {t('step', { n: order })} · {kind}
          </p>
          <h2 className="line-clamp-2 text-lg font-extrabold leading-snug text-text">{title}</h2>
          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm text-text-muted">
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden className="size-3.5 text-[#14B8A6]" strokeWidth={2.4} />
              {time}
            </span>
            {away && distance ? (
              <span className="inline-flex items-center gap-1">
                {away.metres < 20_000 ? (
                  <>
                    <Footprints aria-hidden className="size-3.5 text-[#22C55E]" strokeWidth={2.4} />
                    {t('walk', { minutes: away.minutes, distance })}
                  </>
                ) : (
                  <>
                    <Navigation aria-hidden className="size-3.5 text-[#3B82F6]" strokeWidth={2.4} />
                    {t('away', { distance })}
                  </>
                )}
              </span>
            ) : activity.location?.name ? (
              <span className="min-w-0 truncate">{activity.location.name}</span>
            ) : null}
          </p>
        </div>
        <Link
          href={`/trips/${tripId}/activity/${activity.id}`}
          aria-label={t('openStop', { title })}
          className="grid size-10 shrink-0 place-items-center rounded-pill text-text-muted hover:bg-text/8"
        >
          <ChevronRight aria-hidden className="size-5 rtl:-scale-x-100" />
        </Link>
      </div>
      {geo ? (
        <a
          href={directionsUrl(geo)}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center justify-center gap-2 rounded-pill bg-primary-soft text-sm font-bold text-on-primary-soft transition-transform active:scale-[0.98]"
        >
          <Navigation aria-hidden className="size-4" />
          {t('directions')}
        </a>
      ) : (
        <p className="flex min-h-11 items-center justify-center gap-2 rounded-pill bg-surface-sunken/70 px-3 text-center text-sm text-text-muted">
          <MapPinOff aria-hidden className="size-4 shrink-0" />
          {organizer ? t('notOnMapOrganizer') : t('notOnMap')}
        </p>
      )}
    </article>
  );
}
