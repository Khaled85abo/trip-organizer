'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { pickText, type BigScreenView } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { nextPhoto } from '@/lib/bigScreen/day';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';

const EACH_MS = 12_000;
/** After a photo that would not load: soon, but never in a tight loop. */
const RETRY_MS = 2_000;

type Photo = BigScreenView['photos'][number];

/**
 * The trip's photos, one after another, each whole over its own blurred copy.
 * The next one is loaded and decoded before it fades in, so nothing is seen
 * half drawn; a photo hidden meanwhile leaves the screen with the next answer.
 */
export function ScreenPhotos({ view, now }: { view: BigScreenView; now: Date }) {
  const t = useTranslations('bigScreen');
  const locale = useLocale();
  const format = useFormatter();
  const reduced = useReducedMotionPreference();
  const { photos, trip } = view;
  const [layers, setLayers] = useState<Photo[]>([]);
  const shown = useRef(new Set<string>());
  const known = new Set(photos.map((p) => p.id));
  const visible = layers.filter((p) => known.has(p.id));
  const empty = photos.length === 0;
  const blank = !empty && visible.length === 0;

  const advance = useEffectEvent(async (): Promise<boolean> => {
    const current = visible.at(-1)?.id ?? null;
    const { photo, newRound } = nextPhoto(photos, shown.current, current);
    if (newRound) shown.current = new Set(current ? [current] : []);
    if (!photo || photo.id === current) return true;
    shown.current.add(photo.id);
    const img = new Image();
    img.src = photo.url;
    const ok = await img.decode().then(
      () => true,
      () => false,
    );
    if (ok) setLayers((was) => [...was.slice(-1), photo]);
    return ok;
  });

  useEffect(() => {
    if (empty) return;
    let stop = false;
    let timer = 0;
    const run = async () => {
      const ok = await advance();
      if (!stop) timer = window.setTimeout(() => void run(), ok ? EACH_MS : RETRY_MS);
    };
    void run();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
    // Starts again at once when the photo on screen was hidden.
  }, [empty, blank]);

  return (
    <div className="absolute inset-0 bg-[#000]">
      {visible.map((photo) => (
        <div
          key={photo.id}
          className="absolute inset-0"
          style={reduced ? undefined : { animation: 'fade-in 1800ms ease both' }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed, expiring URL */}
          <img
            src={photo.url}
            alt=""
            className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl"
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed, expiring URL */}
          <img src={photo.url} alt="" className="absolute inset-0 size-full object-contain" />
        </div>
      ))}
      {empty ? (
        <div className="absolute inset-0 grid place-items-center bg-background p-[6vmin] text-center">
          <div className="flex flex-col items-center gap-[3vmin]">
            <Bubble tone={artTone('camera')} active className="size-[34vmin]">
              <ModuleArt kind="camera" live />
            </Bubble>
            <p className="text-[5vmin] font-extrabold text-text">{t('noPhotos')}</p>
          </div>
        </div>
      ) : null}
      <p className="card bg-surface-raised/88 absolute bottom-[3vmin] start-[3vmin] flex max-w-[70vw] items-baseline gap-[2vmin] px-[2.5vmin] py-[1.2vmin] text-[2.8vmin] text-text">
        <span className="truncate font-bold">
          {trip.emoji ? <span aria-hidden>{trip.emoji} </span> : null}
          <bdi>{pickText(trip.title, locale)}</bdi>
        </span>
        <time className="shrink-0 tabular-nums text-text-muted">
          {format.dateTime(now, { hour: 'numeric', minute: '2-digit', timeZone: trip.timeZone })}
        </time>
      </p>
    </div>
  );
}
