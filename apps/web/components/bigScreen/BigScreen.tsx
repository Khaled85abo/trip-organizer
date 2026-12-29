'use client';

import { Maximize, WifiOff } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { pickText, type BigScreenView } from '@trip-organizer/shared';
import { WeatherLive } from '@/components/weather/WeatherLive';
import { WeatherGlass, WeatherScene } from '@/components/weather/WeatherScene';
import { useBigScreen, useBigScreenScene } from '@/lib/bigScreen/useBigScreen';
import { cx } from '@/lib/cx';
import { useScreenAwake } from '@/lib/pwa/screenAwake';
import { calmState } from '@/lib/weather/calm';
import { stepWeather } from '@/lib/weather/stepWeather';
import { ScreenDayView } from './ScreenDayView';
import { ScreenPhotos } from './ScreenPhotos';

/** How long the pointer and the full-screen button stay after a touch of the mouse or remote. */
const AWAKE_MS = 4_000;

/**
 * A TV or a projector (docs/plans/shared-moments.md, section 5): the day or
 * the trip's photos, switched from an organizer's phone. Made to be read from
 * across a room and left alone: nothing on it needs a click.
 */
export function BigScreen({
  token,
  initial,
  ended = false,
}: {
  token: string;
  /** Null when the link ended, or when the server did not answer the page. */
  initial: BigScreenView | null;
  ended?: boolean;
}) {
  const t = useTranslations('bigScreen');
  const locale = useLocale();
  const { view, gone, offline, skewMs } = useBigScreen(token, initial, ended);
  const scene = useBigScreenScene(token, !gone && view?.mode === 'day');
  const now = useScreenClock(view?.now, skewMs);
  const awake = useAwakePointer();
  useScreenAwake(!gone);

  const weather = useMemo(() => {
    if (!scene?.weather) return null;
    const { weather: place, timeZone, today } = scene;
    return (
      stepWeather(
        { enabled: true, timeZone, today, places: [place] },
        { startAt: now.toISOString(), endAt: null },
        place.place,
        timeZone,
        now,
      )?.state ?? null
    );
  }, [scene, now]);
  const sky =
    weather ?? (scene?.weather ? calmState(now, scene.weather.place, scene.timeZone) : null);

  if (!gone && !view)
    return (
      <main id="main" className="grid min-h-dvh place-items-center p-[6vmin] text-center">
        <p role="status" className="text-[4vmin] font-bold text-text-muted">
          {t('connecting')}
        </p>
      </main>
    );
  if (gone || !view)
    return (
      <main id="main" className="grid min-h-dvh place-items-center p-[6vmin] text-center">
        <div className="flex flex-col gap-[2vmin]">
          <h1 className="text-[6vmin] font-extrabold text-text">{t('goneTitle')}</h1>
          <p className="text-[3vmin] text-text-muted">{t('goneBody')}</p>
        </div>
      </main>
    );

  const plate = sky ? scene?.plates.find((p) => p.slot === sky.plate)?.url : null;
  return (
    <main
      id="main"
      className={cx('relative h-dvh w-full overflow-hidden', !awake && 'cursor-none')}
    >
      <h1 className="sr-only">{pickText(view.trip.title, locale)}</h1>
      {view.mode === 'photos' ? (
        <ScreenPhotos view={view} now={now} />
      ) : (
        <>
          {sky ? (
            <WeatherScene
              state={sky}
              plateSrc={plate ?? null}
              coverSrc={scene?.coverUrl ?? null}
              live={<WeatherLive state={sky} plate={Boolean(plate)} />}
            />
          ) : null}
          <WeatherGlass state={sky}>
            <ScreenDayView view={view} now={now} weather={weather} />
          </WeatherGlass>
        </>
      )}
      <div
        className={cx(
          'absolute bottom-[2vmin] end-[2vmin] z-10 flex items-center gap-[1.5vmin] transition-opacity',
          !awake && !offline && 'opacity-0',
        )}
      >
        {offline ? (
          <p
            role="status"
            className="card flex items-center gap-[1vmin] px-[2vmin] py-[1vmin] text-[2vmin]"
          >
            <WifiOff aria-hidden className="size-[2.4vmin]" />
            {t('offline')}
          </p>
        ) : null}
        {awake ? <FullScreenButton label={t('fullScreen')} /> : null}
      </div>
    </main>
  );
}

/** The server's time, ticking: a TV's own clock is often wrong, so it only counts from an answer on. */
function useScreenClock(answeredAt: string | undefined, skewMs: number | null): Date {
  const [ticked, setTicked] = useState<number | null>(null);
  useEffect(() => {
    if (skewMs === null) return;
    const tick = () => setTicked(Date.now() + skewMs);
    const handle = window.setInterval(tick, 5_000);
    return () => window.clearInterval(handle);
  }, [skewMs]);
  const at = Math.max(ticked ?? 0, answeredAt ? Date.parse(answeredAt) : 0);
  return useMemo(() => new Date(at), [at]);
}

function useAwakePointer(): boolean {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setAwake(false), AWAKE_MS);
    };
    window.addEventListener('pointermove', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  return awake;
}

function FullScreenButton({ label }: { label: string }) {
  if (typeof document === 'undefined' || !document.fullscreenEnabled) return null;
  if (document.fullscreenElement) return null;
  return (
    <button
      type="button"
      onClick={() => void document.documentElement.requestFullscreen().catch(() => undefined)}
      className="card flex min-h-12 items-center gap-2 px-4 font-bold text-text"
    >
      <Maximize aria-hidden className="size-5" />
      {label}
    </button>
  );
}
