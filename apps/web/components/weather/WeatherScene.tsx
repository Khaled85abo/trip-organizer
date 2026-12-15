'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { SceneState } from '@trip-organizer/shared';
import { cx } from '@/lib/cx';
import { SeasonBranch } from './SeasonBranch';

/**
 * The weather behind My Trip (docs/plans/weather-scenes.md, 3.2–3.3): the
 * painted plate of the trip's scene set for the state, or, without one, the
 * theme's sky and the cover photo graded by the weather; the season's branch;
 * the haze behind the cards; and the live layer on top (passed in). A new
 * state's plate is decoded first, then fades in over the old one (600 ms; at
 * once under reduced motion). Decorative: the badge says the weather in words.
 */
export interface WeatherSceneProps {
  state: SceneState;
  /** The plate for the state (`state.plate`) from the trip's scene set, if painted. */
  plateSrc: string | null;
  /** Narrower copies for `srcset` (`url 780w, url 1290w`). */
  plateSrcSet?: string;
  /** The trip's cover photo, shown graded when there is no plate. */
  coverSrc?: string | null;
  /** `fixed` behind the whole screen (My Trip), `absolute` inside a box (gallery, stories). */
  position?: 'fixed' | 'absolute';
  /** The live layer (rain, snow, leaves, stars…), drawn above the plate and the haze. */
  live?: ReactNode;
  className?: string;
}

interface Layer {
  key: string;
  state: SceneState;
  plateSrc: string | null;
  plateSrcSet?: string;
  coverSrc: string | null;
}

const layerKey = (l: Omit<Layer, 'key'>) =>
  [
    l.plateSrc ?? '',
    l.coverSrc ?? '',
    l.state.condition,
    l.state.light,
    l.state.season,
    l.state.glow,
  ].join('|');

async function decoded(src: string | null) {
  if (!src || typeof Image === 'undefined') return;
  const img = new Image();
  img.src = src;
  // A plate that fails to decode still swaps in: the layer then shows its haze and branch.
  if (typeof img.decode === 'function') await img.decode().catch(() => undefined);
}

export function WeatherScene({
  state,
  plateSrc,
  plateSrcSet,
  coverSrc = null,
  position = 'fixed',
  live,
  className,
}: WeatherSceneProps) {
  const next: Layer = { state, plateSrc, plateSrcSet, coverSrc, key: '' };
  next.key = layerKey(next);
  const [layers, setLayers] = useState<Layer[]>(() => [next]);
  const top = layers[layers.length - 1]!;

  useEffect(() => {
    if (top.key === next.key) return;
    let cancelled = false;
    const incoming = next;
    void decoded(incoming.plateSrc ?? incoming.coverSrc).then(() => {
      if (cancelled) return;
      setLayers((current) => [...current.slice(-1), incoming]);
      // The old layer goes once the new one has faded in.
      window.setTimeout(() => {
        if (!cancelled) setLayers((current) => current.slice(-1));
      }, 700);
    });
    return () => {
      cancelled = true;
    };
    // `next.key` covers every input that changes the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next.key]);

  return (
    <div
      aria-hidden
      className={cx('weather-scene no-print', className)}
      data-position={position}
      data-weather={top.state.condition}
      data-light={top.state.light}
      data-season={top.state.season}
    >
      {layers.map((layer) => (
        <SceneLayer key={layer.key} layer={layer} />
      ))}
      {live}
    </div>
  );
}

function SceneLayer({ layer }: { layer: Layer }) {
  const { state } = layer;
  const kind = layer.plateSrc ? 'plate' : layer.coverSrc ? 'cover' : 'sky';
  return (
    <div
      className="weather-layer"
      data-kind={kind}
      data-weather={state.condition}
      data-light={state.light}
      data-season={state.season}
      data-plate={state.plate}
      data-glow={state.glow || undefined}
    >
      {layer.plateSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- plates are signed, expiring URLs or local files
        <img
          className="weather-plate"
          src={layer.plateSrc}
          srcSet={layer.plateSrcSet}
          sizes="100vw"
          alt=""
          decoding="async"
          fetchPriority="high"
        />
      ) : (
        <>
          <div className="weather-sky" />
          {layer.coverSrc ? (
            <div className="weather-cover">
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed, expiring URL */}
              <img src={layer.coverSrc} alt="" decoding="async" />
            </div>
          ) : null}
          <div className="weather-grade" />
        </>
      )}
      <div className="weather-haze" />
      <div className="weather-branch">
        <SeasonBranch season={state.season} />
      </div>
    </div>
  );
}

/**
 * Tints the cards and pills inside it for the state (see weather.css): see-through
 * blue at night, icier in snow, cooler in rain and storm. Adds no box of its own.
 */
export function WeatherGlass({
  state,
  children,
}: {
  state: Pick<SceneState, 'condition' | 'light'> | null;
  children: ReactNode;
}) {
  if (!state) return <>{children}</>;
  return (
    <div className="weather-scope">
      <div className="weather-tint" data-weather={state.condition} data-light={state.light}>
        {children}
      </div>
    </div>
  );
}
