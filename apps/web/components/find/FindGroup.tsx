'use client';

import { Compass, Flag, MapPin, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { distanceMeters, pickText, sunElevation, type GeoPoint } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { ModuleArt } from '@/components/art/ModuleArt';
import { StampButton } from '@/components/passport/StampButton';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero } from '@/components/ui/PageHero';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import {
  ARRIVED_METERS,
  bearingDeg,
  displayDistance,
  headingFrom,
  relativeAngle,
  smoothHeading,
} from '@/lib/find/bearing';
import { findTargets, type FindTarget } from '@/lib/find/targets';
import { useModalIsolation } from '@/lib/a11y/useModalIsolation';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { usePortalContainer } from '@/lib/theme/usePortalContainer';
import { useLocationShares } from '@/lib/parse/locationShares';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { useScreenAwake } from '@/lib/pwa/screenAwake';
import { buildPoints } from '@/lib/trip/points';

/**
 * Find the group (docs/plans/day-companions.md, section 4). The compass
 * points a big arrow at the meeting point (or a guide sharing their
 * position) with the distance, from the phone's GPS and compass alone: no map
 * and no signal needed. The beacon turns a guide's phone into a tour flag.
 */
export function FindGroupScreen({ tripId, step }: { tripId: string; step?: string }) {
  const t = useTranslations('find');
  const { data, isPending } = useTimeline(tripId);
  if (isPending) return <Skeleton className="h-96 rounded-card" />;
  if (!data) return <EmptyState title={t('loadError')} />;
  return <FindGroup timeline={data} step={step} />;
}

function FindGroup({ timeline, step }: { timeline: Timeline; step?: string }) {
  const t = useTranslations('find');
  const [mode, setMode] = useState<'compass' | 'beacon'>('compass');
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageHero art="pin" title={t('title')} tagline={t('tagline')} />
      <SegmentedControl
        label={t('modeLabel')}
        value={mode}
        onChange={setMode}
        options={[
          {
            value: 'compass',
            label: t('compass'),
            icon: <Compass aria-hidden className="size-4" />,
          },
          { value: 'beacon', label: t('beacon'), icon: <Flag aria-hidden className="size-4" /> },
        ]}
      />
      {mode === 'compass' ? (
        <CompassPanel timeline={timeline} step={step} />
      ) : (
        <BeaconPanel timeline={timeline} />
      )}
    </div>
  );
}

type Permission = 'idle' | 'on' | 'denied';

/** The phone's position, watched while the compass is on. */
function usePosition(on: boolean) {
  const [position, setPosition] = useState<{
    place: GeoPoint;
    accuracy: number;
    course: number | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!on || !('geolocation' in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setError(null);
        setPosition({
          place: { lat: p.coords.latitude, lng: p.coords.longitude },
          accuracy: p.coords.accuracy,
          course:
            typeof p.coords.heading === 'number' && !Number.isNaN(p.coords.heading)
              ? p.coords.heading
              : null,
        });
      },
      (e) => setError(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable'),
      { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [on]);
  return { position, error };
}

/** Which way the phone faces, from its compass; smoothed. Null without a compass. */
function useHeading(on: boolean) {
  const [heading, setHeading] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const onEvent = (e: DeviceOrientationEvent) => {
      const next = headingFrom(
        e as DeviceOrientationEvent & { webkitCompassHeading?: number },
        screen.orientation?.angle ?? 0,
      );
      if (next === null) return;
      last.current = smoothHeading(last.current, next);
      setHeading(last.current);
    };
    const name =
      'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(name, onEvent as EventListener);
    return () => window.removeEventListener(name, onEvent as EventListener);
  }, [on]);
  return heading;
}

function CompassPanel({ timeline, step }: { timeline: Timeline; step?: string }) {
  const t = useTranslations('find');
  const locale = useLocale();
  const format = useFormatter();
  const now = useNow({ updateInterval: 30_000 });
  const reduced = useReducedMotionPreference();
  const { data: shares } = useLocationShares(timeline.trip.id);
  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const targets = useMemo(
    () => findTargets(points, shares ?? [], timeline.roster, timeline.me.memberId, now, step),
    [points, shares, timeline.roster, timeline.me.memberId, now, step],
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const target = targets.find((x) => x.id === chosen) ?? targets[0];
  const [permission, setPermission] = useState<Permission>('idle');
  const { position, error } = usePosition(permission === 'on');
  const compass = useHeading(permission === 'on');
  useScreenAwake(permission === 'on');

  const start = async () => {
    const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
      .requestPermission;
    if (ask) {
      const answer = await ask().catch(() => 'denied');
      if (answer !== 'granted') {
        setPermission('denied');
        return;
      }
    }
    setPermission('on');
  };

  if (!targets.length) {
    return (
      <EmptyState
        illustration={<MapPin aria-hidden className="size-12" />}
        title={t('noTarget')}
        body={t('noTargetBody')}
      />
    );
  }

  const label = (x: FindTarget) => (x.kind === 'guide' ? x.name : pickText(x.title, locale));
  const heading = compass ?? position?.course ?? null;
  const distance = position && target ? distanceMeters(position.place, target.place) : null;
  const arrived =
    distance !== null && distance <= Math.max(ARRIVED_METERS, Math.min(position!.accuracy, 40));
  const angle =
    position && target && heading !== null
      ? relativeAngle(bearingDeg(position.place, target.place), heading)
      : null;
  const shown = distance !== null ? displayDistance(distance) : null;

  return (
    <div className="flex flex-col items-center gap-5">
      {targets.length > 1 ? (
        <div
          role="group"
          aria-label={t('targetLabel')}
          className="flex flex-wrap justify-center gap-2"
        >
          {targets.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === target?.id}
              onClick={() => setChosen(x.id)}
              className={cx(
                'min-h-11 rounded-pill px-4 text-sm font-semibold ring-1 ring-inset',
                x.id === target?.id
                  ? 'bg-primary text-on-primary ring-primary'
                  : 'glass text-text ring-border',
              )}
            >
              {t(`kinds.${x.kind}`)} · {label(x)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="relative grid size-72 place-items-center rounded-full glass shadow-raised ring-1 ring-border sm:size-80">
        <div
          aria-hidden
          className="absolute inset-4 rounded-full border-2 border-dashed border-border"
        />
        {arrived ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <Bubble tone="violet" active className="size-24">
              <ModuleArt kind="pin" live />
            </Bubble>
            <p className="text-2xl font-extrabold text-text">{t('arrived')}</p>
          </div>
        ) : angle !== null ? (
          <CompassArrow angle={angle} reduced={reduced} />
        ) : (
          <Compass aria-hidden className="size-20 text-text-muted" />
        )}
      </div>

      <div aria-live="polite" className="flex flex-col items-center gap-1 text-center">
        {target ? <p className="text-lg font-bold text-text">{label(target)}</p> : null}
        {shown && !arrived ? (
          <p className="text-5xl font-extrabold tabular-nums text-text">
            {format.number(shown.value, { style: 'unit', unit: shown.unit, unitDisplay: 'short' })}
          </p>
        ) : null}
        {permission === 'on' && position && heading === null ? (
          <p className="max-w-xs text-sm text-text-muted">{t('noCompass')}</p>
        ) : null}
        {position && position.accuracy > 50 ? (
          <p className="text-sm text-text-muted">
            {t('accuracy', { meters: Math.round(position.accuracy) })}
          </p>
        ) : null}
      </div>

      {permission === 'idle' ? (
        <Button size="lg" onClick={() => void start()}>
          <Compass aria-hidden className="size-5" />
          {t('start')}
        </Button>
      ) : null}
      {permission === 'denied' || error === 'denied' ? (
        <Notice tone="warning">{t('denied')}</Notice>
      ) : error === 'unavailable' ? (
        <Notice tone="warning">{t('unavailable')}</Notice>
      ) : null}
      {arrived && target?.kind !== 'guide' ? (
        <ArrivedAction target={target!} timeline={timeline} />
      ) : null}
      <p className="text-center text-sm text-text-muted">{t('privacy')}</p>
    </div>
  );
}

/** The big arrow. It turns the short way: 179° to −179° is two degrees, not a whole spin. */
function CompassArrow({ angle, reduced }: { angle: number; reduced: boolean }) {
  const [turned, setTurned] = useState(angle);
  const step = relativeAngle(angle, turned);
  if (Math.abs(step) > 0.5) setTurned(turned + step);
  return (
    <motion.svg
      viewBox="0 0 100 100"
      aria-hidden
      className="size-44 drop-shadow-lg"
      animate={{ rotate: turned }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 20 }}
    >
      <defs>
        <linearGradient id="arrow-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-primary)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--color-primary) 70%, black)" />
        </linearGradient>
      </defs>
      <path
        d="M50 6 L80 78 L50 62 L20 78 Z"
        fill="url(#arrow-fill)"
        stroke="white"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M50 10 L50 62 L22 76 Z" fill="white" opacity="0.25" />
    </motion.svg>
  );
}

/** Within 20 m: *I'm here* stamps the step in the passport (docs/plans/day-companions.md, D6). */
function ArrivedAction({
  target,
  timeline,
}: {
  target: FindTarget;
  timeline: Timeline;
}): ReactNode {
  const activity =
    target.kind !== 'guide'
      ? timeline.activities.find((a) => a.id === target.activityId)
      : undefined;
  if (!activity) return null;
  return (
    <StampButton
      tripId={timeline.trip.id}
      activity={activity}
      passportOn={timeline.trip.settings.passport}
      source="compass"
    />
  );
}

function BeaconPanel({ timeline }: { timeline: Timeline }) {
  const t = useTranslations('find');
  const [on, setOn] = useState(false);
  // The beacon portals into the trip's themed root, so it wears the trip's colour.
  const [anchor, themed] = usePortalContainer();
  return (
    <div ref={anchor} className="flex flex-col items-center gap-4 text-center">
      <p className="text-text-muted">{t('beaconBody')}</p>
      <Button size="lg" onClick={() => setOn(true)}>
        <Flag aria-hidden className="size-5" />
        {t('beaconStart')}
      </Button>
      {on ? <Beacon timeline={timeline} container={themed} onClose={() => setOn(false)} /> : null}
    </div>
  );
}

/**
 * The tour flag: the whole screen in the trip's colour with its icon,
 * pulsing slowly, the screen kept on. At night it flashes slowly instead
 * (one cycle in two seconds: far below WCAG 2.3.1's three flashes a second);
 * under reduced motion it glows steadily.
 */
function Beacon({
  timeline,
  container,
  onClose,
}: {
  timeline: Timeline;
  container: HTMLElement | null;
  onClose: () => void;
}) {
  const t = useTranslations('find');
  const ref = useRef<HTMLDivElement>(null);
  useModalIsolation(ref, true, onClose);
  const locale = useLocale();
  const reduced = useReducedMotionPreference();
  const now = useNow({ updateInterval: 60_000 });
  useScreenAwake(true);
  const place = timeline.trip.destinationGeo;
  const night = place ? sunElevation(now, place) < -2 : now.getHours() >= 20 || now.getHours() < 6;
  const pulse = reduced
    ? {}
    : night
      ? { backgroundColor: ['var(--color-primary)', '#ffffff', 'var(--color-primary)'] }
      : { scale: [1, 1.08, 1], opacity: [1, 0.85, 1] };

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t('beacon')}
      className="fixed inset-0 z-[70] grid place-items-center overflow-hidden"
      style={{ background: 'var(--color-primary)' }}
    >
      <motion.div
        aria-hidden
        className="absolute inset-0"
        style={{ background: 'var(--color-primary)' }}
        animate={night ? pulse : {}}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="relative flex flex-col items-center gap-6 px-6 text-center text-on-primary"
        animate={night ? {} : pulse}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
      >
        {timeline.trip.emoji ? (
          <span aria-hidden className="text-[9rem] leading-none drop-shadow-xl">
            {timeline.trip.emoji}
          </span>
        ) : (
          <ModuleArt kind="pin" className="size-48 drop-shadow-xl" />
        )}
        <p className="text-4xl font-extrabold">{pickText(timeline.trip.title, locale)}</p>
        <p className="text-xl font-semibold">{t('beaconFollow')}</p>
      </motion.div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('beaconStop')}
        autoFocus
        className="absolute end-4 top-[max(1rem,env(safe-area-inset-top))] grid size-12 place-items-center rounded-full bg-[rgb(0_0_0/0.3)] text-[#fff]"
      >
        <X aria-hidden className="size-6" />
      </button>
    </div>,
    container ?? document.body,
  );
}
