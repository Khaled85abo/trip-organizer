'use client';

import { Heart, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { utcToZonedDate } from '@trip-organizer/shared';
import { TripMap, type MapView } from '@/components/map/TripMap';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ModuleArt } from '@/components/art/ModuleArt';
import { PageHero } from '@/components/ui/PageHero';
import { SecureImage } from '@/components/ui/SecureImage';
import { Skeleton } from '@/components/ui/Skeleton';
import { useMapPins, type MapPinItem } from '@/lib/parse/sharedMoments';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { HeartPin, PinSheet } from './MapPins';
import { PinComposer } from './PinComposer';

/** Where a member starts looking: the day's steps, else the trip's, else its destination. */
export function startView(timeline: Timeline, now: Date): MapView {
  const tz = timeline.trip.timeZone;
  const today = utcToZonedDate(now, tz);
  const located = timeline.activities.filter((a) => a.location?.geo);
  const todays = located.filter((a) => utcToZonedDate(new Date(a.startAt), tz) === today);
  const fit = (todays.length ? todays : located).map((a) => a.location!.geo!);
  if (fit.length) return { key: 'start', fit };
  const center = timeline.trip.destinationGeo;
  return center ? { key: 'start', center, zoom: 12 } : { key: 'start', zoom: 4 };
}

/**
 * Our map (docs/plans/shared-moments.md, section 3): the places members
 * recommend to each other, on a map and as a list for those who cannot use one.
 */
export function OurMap({ tripId }: { tripId: string }) {
  const t = useTranslations('ourMap');
  const { data: timeline } = useTimeline(tripId);
  const { data: pins, isPending } = useMapPins(tripId);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const start = useMemo(() => (timeline ? startView(timeline, new Date()) : null), [timeline]);
  // The map shows every pin, and moves only when their places change.
  const view = useMemo<MapView | null>(() => {
    if (!start || !pins?.length) return start;
    return {
      key: pins.map((p) => p.id).join(),
      ...(pins.length === 1 ? { center: pins[0]!.geo, zoom: 14 } : { fit: pins.map((p) => p.geo) }),
    };
  }, [start, pins]);
  if (isPending || !timeline || !view || !start) return <Skeleton className="h-96 rounded-card" />;
  if (!pins) return <EmptyState title={t('loadError')} />;

  const { ourMap } = timeline.trip.settings;
  const canAdd = ourMap && timeline.trip.status !== 'archived';
  const open = pins.find((p) => p.id === openId);
  const nameOf = new Map(timeline.roster.map((m) => [m.id, m.displayName]));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero
        art="pin"
        title={t('title')}
        tagline={ourMap ? t('tagline') : t('off')}
        actions={
          canAdd ? (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden className="size-4" />
              {t('add')}
            </Button>
          ) : undefined
        }
      />
      {pins.length ? (
        <>
          <TripMap
            label={t('mapLabel')}
            markers={pins.map((p) => ({
              id: p.id,
              geo: p.geo,
              z: p.id === openId ? 2 : 1,
              node: (
                <HeartPin
                  label={p.text}
                  selected={p.id === openId}
                  onSelect={() => setOpenId(p.id)}
                />
              ),
            }))}
            view={view}
            padding={PADDING}
            className="h-[22rem] rounded-card shadow-card sm:h-[26rem]"
          />
          <ul aria-label={t('listLabel')} className="flex flex-col gap-2">
            {pins.map((p) => (
              <li key={p.id}>
                <PinRow pin={p} name={nameOf.get(p.memberId)} onOpen={() => setOpenId(p.id)} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          illustration={<ModuleArt kind="pin" live />}
          tone="rose"
          title={t('empty')}
          body={canAdd ? t('emptyHint') : undefined}
        />
      )}
      {adding ? (
        <PinComposer timeline={timeline} start={start} onClose={() => setAdding(false)} />
      ) : null}
      {open ? <PinSheet timeline={timeline} pin={open} onClose={() => setOpenId(null)} /> : null}
    </div>
  );
}

const PADDING = { top: 48, bottom: 48, left: 48, right: 48 };

function PinRow({
  pin,
  name,
  onOpen,
}: {
  pin: MapPinItem;
  name: string | undefined;
  onOpen: () => void;
}) {
  const heart = (
    <span className="grid size-14 shrink-0 place-items-center rounded-control bg-[#FFE4E6] text-[#E11D48]">
      <Heart aria-hidden className="size-6 fill-current" />
    </span>
  );
  return (
    <button
      type="button"
      onClick={onOpen}
      className="card flex w-full items-center gap-3 p-3 text-start transition-transform active:scale-[0.99]"
    >
      {pin.photoId ? (
        <SecureImage
          objectClass="Photo"
          objectId={pin.photoId}
          alt=""
          className="size-14 shrink-0 rounded-control"
          fallback={heart}
        />
      ) : (
        heart
      )}
      <span className="flex min-w-0 flex-col">
        <span className="font-bold text-text">
          <bdi>{pin.text}</bdi>
        </span>
        {name ? (
          <span className="text-sm text-text-muted">
            <bdi>{name}</bdi>
          </span>
        ) : null}
      </span>
    </button>
  );
}
