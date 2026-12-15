'use client';

import { useEffect, useRef, useState } from 'react';
import type { SceneState } from '@trip-organizer/shared';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import type { LiveParams } from '@/lib/weather/live/plan';
import type { WeatherEffect } from '@/lib/weather/live/effect';

/**
 * The live weather layer over the scene (docs/plans/weather-scenes.md, 3.2):
 * a canvas on the ambient engine, loaded after first paint and only while it
 * is on screen. Under reduced motion (device or in-app) it draws one still
 * frame: the particles frozen, no flashes. A new state eases in over the old
 * one; still frames simply redraw.
 */
export function WeatherLive({ state, plate }: { state: SceneState; plate: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotionPreference();
  const [visible, setVisible] = useState(false);
  const effect = useRef<WeatherEffect | null>(null);

  const params: Omit<LiveParams, 'rtl'> = {
    condition: state.condition,
    light: state.light,
    season: state.season,
    intensity: state.intensity,
    windMs: state.windMs,
    leanDeg: state.leanDeg,
    glow: state.glow,
    plate,
  };
  const key = JSON.stringify(params);
  // A still frame redraws by starting again; a moving layer eases to the new state instead.
  const restartKey = reduced ? key : '';
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(Boolean(entry?.isIntersecting)),
    );
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !visible) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = async () => {
      const [{ startAmbient }, { createWeatherEffect }] = await Promise.all([
        import('@/lib/theme/ambient/engine'),
        import('@/lib/weather/live/effect'),
      ]);
      if (cancelled) return;
      const rtl = getComputedStyle(canvas).direction === 'rtl';
      const live = createWeatherEffect({ ...latest.current, rtl }, { still: reduced });
      effect.current = live;
      stop = startAmbient(canvas, live, { colors: [], dark: false, still: reduced });
    };
    const handle = window.setTimeout(() => void start(), 0);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
      stop?.();
      effect.current = null;
    };
  }, [visible, reduced, restartKey]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduced) return;
    effect.current?.update({
      ...latest.current,
      rtl: getComputedStyle(canvas).direction === 'rtl',
    });
  }, [key, reduced]);

  return <canvas ref={ref} aria-hidden className="weather-live" />;
}
