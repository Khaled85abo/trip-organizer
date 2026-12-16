'use client';

import { useMemo, type ReactNode } from 'react';
import { WeatherLive } from '@/components/weather/WeatherLive';
import { WeatherScene } from '@/components/weather/WeatherScene';
import type { GuideScene as Scene } from '@/lib/guide/chapters';
import { cx } from '@/lib/cx';
import { parseWeatherOverride } from '@/lib/weather/override';

/**
 * A painted scene behind a chapter's title (docs/plans/guide.md, 3.3): one of
 * the weather plates with its live layer (rain, fog, snow, stars), still under
 * reduced motion. The story's weather moves with the story. Decorative.
 */
export function GuideScene({
  scene,
  className,
  children,
}: {
  scene: Scene;
  className?: string;
  children?: ReactNode;
}) {
  const state = useMemo(
    () =>
      parseWeatherOverride({
        weather: scene.weather,
        light: scene.light,
        season: scene.season,
        temp: String(scene.temp),
        glow: scene.glow ? '1' : undefined,
      })!,
    [scene.weather, scene.light, scene.season, scene.temp, scene.glow],
  );
  const plate = `/weather/temporary/${state.plate}`;
  return (
    <div className={cx('guide-scene relative isolate overflow-hidden', className)}>
      <WeatherScene
        state={state}
        position="absolute"
        plateSrc={`${plate}-780.webp`}
        plateSrcSet={`${plate}-780.webp 780w, ${plate}.webp 1290w`}
        live={<WeatherLive state={state} plate />}
      />
      {children ? <div className="relative z-10">{children}</div> : null}
    </div>
  );
}
