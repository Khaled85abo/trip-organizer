'use client';

import {
  Banknote,
  Droplet,
  Navigation,
  Pill,
  Signpost,
  Toilet,
  type LucideIcon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { distanceMeters, type GeoPoint } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/lib/cx';
import { displayDistance } from '@/lib/find/bearing';
import { essentials, type Away, type Essential, type NearbyPlace } from '@/lib/map/nearby';
import { useNearest } from '@/lib/map/useNearby';
import { directionsUrl } from '@/lib/parse/help';

/**
 * Toilets, drinking water, pharmacies and cash machines
 * (docs/plans/close-at-hand.md, section 5): small pins under the trip's own,
 * off until somebody asks for them.
 */
const looks: Record<Essential, { Icon: LucideIcon; colour: string }> = {
  toilet: { Icon: Toilet, colour: 'from-[#8B7CF6] to-[#6D28D9]' },
  water: { Icon: Droplet, colour: 'from-[#38BDF8] to-[#0369A1]' },
  pharmacy: { Icon: Pill, colour: 'from-[#34D399] to-[#047857]' },
  atm: { Icon: Banknote, colour: 'from-[#94A3B8] to-[#475569]' },
};

/** How far to look for the list: a quarter of an hour on foot. */
const REACH = 1200;
const NONE: Essential[] = [];

export function EssentialIcon({ kind, className }: { kind: Essential; className?: string }) {
  const { Icon, colour } = looks[kind];
  return (
    <span
      aria-hidden
      className={cx(
        'grid shrink-0 place-items-center rounded-pill bg-linear-to-b text-[#FFFFFF] shadow-card ring-2 ring-surface-raised',
        colour,
        className ?? 'size-7',
      )}
    >
      <Icon className="size-[58%]" strokeWidth={2.4} />
    </span>
  );
}

/** Metres in fives, kilometres with one decimal, in the reader's own form. */
export function useDistanceText() {
  const format = useFormatter();
  return (metres: number) => {
    const { value, unit } = displayDistance(metres);
    return format.number(value, { style: 'unit', unit });
  };
}

export function NearbyPin({ place, onSelect }: { place: NearbyPlace; onSelect: () => void }) {
  const t = useTranslations('nearby');
  return (
    <button
      type="button"
      aria-label={[t(`kinds.${place.kind}`), place.name].filter(Boolean).join(', ')}
      onClick={onSelect}
      className="group grid size-11 place-items-center rounded-pill outline-none focus-visible:outline-2 focus-visible:outline-focus"
    >
      <EssentialIcon
        kind={place.kind}
        className="size-7 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none"
      />
    </button>
  );
}

/** Opens the choice; the chosen kinds stand in it. */
export function NearbyButton({
  chosen,
  tooFar,
  onOpen,
}: {
  chosen: Essential[];
  /** The map shows too much to put them on: come closer. */
  tooFar: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations('nearby');
  return (
    <button
      type="button"
      onClick={onOpen}
      className="glass pointer-events-auto flex min-h-10 items-center gap-2 rounded-pill py-1.5 ps-2.5 pe-3.5 text-sm font-bold text-text shadow-card"
    >
      {chosen.length ? (
        <span className="flex -space-x-1.5 rtl:space-x-reverse">
          {chosen.map((kind) => (
            <EssentialIcon key={kind} kind={kind} className="size-6" />
          ))}
        </span>
      ) : (
        <Signpost aria-hidden className="size-5 text-primary" />
      )}
      {chosen.length && tooFar ? t('zoomIn') : t('title')}
    </button>
  );
}

function PlaceLine({ place, onShow }: { place: Away; onShow?: () => void }) {
  const t = useTranslations('nearby');
  const distance = useDistanceText();
  return (
    <li className="flex items-center gap-3 py-2.5">
      <EssentialIcon kind={place.kind} className="size-9" />
      <button
        type="button"
        onClick={onShow}
        className="min-w-0 flex-1 rounded-control text-start outline-offset-4"
      >
        <span className="block font-bold text-text">{t(`kinds.${place.kind}`)}</span>
        <span className="block text-sm text-text-muted">
          {distance(place.metres)}
          {place.name ? (
            <>
              {' · '}
              <bdi>{place.name}</bdi>
            </>
          ) : null}
        </span>
      </button>
      <DirectionsLink
        geo={place.geo}
        label={t('directionsTo', { place: t(`kinds.${place.kind}`) })}
      />
    </li>
  );
}

function DirectionsLink({ geo, label }: { geo: GeoPoint; label: string }) {
  return (
    <a
      href={directionsUrl(geo)}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      title={label}
      className="grid size-11 shrink-0 place-items-center rounded-pill text-primary ring-1 ring-inset ring-border"
    >
      <Navigation aria-hidden className="size-4" />
    </a>
  );
}

/** What to show, and the nearest of each: the list says what the pins say, without a map. */
export function NearbySheet({
  open,
  onOpenChange,
  chosen,
  onChange,
  from,
  onShow,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  chosen: Essential[];
  onChange: (chosen: Essential[]) => void;
  /** Where the distances are from: the member, or the step in focus. */
  from: { geo: GeoPoint; text: string } | null;
  onShow: (place: NearbyPlace) => void;
}) {
  const t = useTranslations('nearby');
  const tm = useTranslations('map');
  const { found, pending } = useNearest(from?.geo, open ? chosen : NONE, REACH);
  // The two nearest of each kind, in one list by distance.
  const list = useMemo(
    () =>
      chosen
        .flatMap((kind) => found.filter((p) => p.kind === kind).slice(0, 2))
        .sort((a, b) => a.metres - b.metres),
    [chosen, found],
  );
  const missing = pending ? [] : chosen.filter((kind) => !found.some((p) => p.kind === kind));
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('title')}
      description={t('hint')}
      closeLabel={tm('close')}
    >
      <div className="flex flex-col gap-5">
        <div role="group" aria-label={t('title')} className="grid grid-cols-2 gap-2">
          {essentials.map((kind) => {
            const on = chosen.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange(essentials.filter((k) => (k === kind ? !on : chosen.includes(k))))
                }
                className={cx(
                  'flex min-h-14 items-center gap-2.5 rounded-[1.25rem] px-3 py-2 text-start text-sm font-bold text-text ring-1 ring-inset transition-colors',
                  on ? 'bg-primary-soft/60 ring-2 ring-primary' : 'ring-border hover:bg-text/8',
                )}
              >
                <EssentialIcon kind={kind} className="size-9" />
                {t(`kinds.${kind}`)}
              </button>
            );
          })}
        </div>
        {from && chosen.length ? (
          <section className="flex flex-col gap-1">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-text-muted">
              {from.text}
            </h3>
            {list.length ? (
              <ul className="flex flex-col divide-y divide-border/60">
                {list.map((place) => (
                  <PlaceLine key={place.id} place={place} onShow={() => onShow(place)} />
                ))}
              </ul>
            ) : null}
            <p role="status" className="text-sm text-text-muted">
              {pending
                ? t('looking')
                : missing.length
                  ? t('none', { kinds: missing.map((kind) => t(`kinds.${kind}`)).join(', ') })
                  : ''}
            </p>
          </section>
        ) : null}
        <p className="text-sm text-text-muted">{t('honest')}</p>
      </div>
    </Dialog>
  );
}

/** One place, tapped on the map. */
export function PlaceSheet({
  place,
  from,
  onClose,
}: {
  place: NearbyPlace;
  from: { geo: GeoPoint; text: string } | null;
  onClose: () => void;
}) {
  const t = useTranslations('nearby');
  const tm = useTranslations('map');
  const distance = useDistanceText();
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        <span className="inline-flex items-center gap-3">
          <EssentialIcon kind={place.kind} className="size-9" />
          {t(`kinds.${place.kind}`)}
        </span>
      }
      closeLabel={tm('close')}
    >
      <div className="flex flex-col gap-4">
        {place.name ? (
          <p className="text-lg font-bold text-text">
            <bdi>{place.name}</bdi>
          </p>
        ) : null}
        {from ? (
          <p className="text-text">
            {from.text}: <b>{distance(distanceMeters(from.geo, place.geo))}</b>
          </p>
        ) : null}
        <Button asChild className="w-full sm:w-fit">
          <a href={directionsUrl(place.geo)} target="_blank" rel="noreferrer">
            <Navigation aria-hidden className="size-4" />
            {tm('directions')}
          </a>
        </Button>
        <p className="text-sm text-text-muted">{t('honest')}</p>
      </div>
    </Dialog>
  );
}

const TOILET: Essential[] = ['toilet'];

/**
 * The nearest toilet to a step whose organizer has described none, for a
 * member whose own profile says they need one close by. Worked out on their
 * phone; nobody is told.
 */
export function useNearestToilet(geo: GeoPoint | null, needed: boolean): Away | null {
  return useNearest(geo, needed ? TOILET : NONE, REACH).found[0] ?? null;
}

export function NearestToilet({ geo }: { geo: GeoPoint | null }) {
  const t = useTranslations('nearby');
  const distance = useDistanceText();
  const toilet = useNearestToilet(geo, true);
  if (!toilet) return null;
  return (
    <div className="flex items-center gap-3 rounded-[1.25rem] bg-primary-soft/40 p-3">
      <EssentialIcon kind="toilet" className="size-9" />
      <p className="min-w-0 flex-1 text-sm">
        <span className="block font-bold text-text">
          {t('nearestToilet', { distance: distance(toilet.metres) })}
        </span>
        <span className="block text-text-muted">{t('honest')}</span>
      </p>
      <DirectionsLink geo={toilet.geo} label={t('directionsTo', { place: t('kinds.toilet') })} />
    </div>
  );
}
