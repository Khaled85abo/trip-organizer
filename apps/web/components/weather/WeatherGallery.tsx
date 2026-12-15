'use client';

import { seasons, type SceneState } from '@trip-organizer/shared';
import { allSceneStates, parseWeatherOverride } from '@/lib/weather/override';
import { WeatherLive } from './WeatherLive';
import { WeatherGlass, WeatherScene } from './WeatherScene';

/**
 * The weather gallery (development only, not translated): each state as a
 * phone-shaped tile with a pill and a card on the tinted glass, or one state
 * full screen from the address (`?weather=…`), as My Trip will show it.
 */
type Show = 'plates' | 'cover' | 'sky';

const plate = (state: SceneState, width: 780 | 1290 = 780) =>
  `/weather/temporary/${state.plate}${width === 780 ? '-780' : ''}.webp`;
/** A stand-in for an organizer's cover photo, to review the grading. */
const COVER = '/weather/temporary/clear-day-summer-780.webp';

function sources(state: SceneState, show: Show) {
  return {
    plateSrc: show === 'plates' ? plate(state) : null,
    plateSrcSet:
      show === 'plates' ? `${plate(state)} 780w, ${plate(state, 1290)} 1290w` : undefined,
    coverSrc: show === 'cover' ? COVER : null,
  };
}

function Sample({ state, large = false }: { state: SceneState; large?: boolean }) {
  return (
    <WeatherGlass state={state}>
      <div
        className={
          large
            ? 'mx-auto flex max-w-md flex-col gap-3 px-4 pt-[38vh]'
            : 'absolute inset-x-3 top-[40%] flex flex-col gap-2'
        }
      >
        <span className="glass self-center rounded-pill px-3 py-1 text-xs font-bold text-text">
          Free time / Activities
        </span>
        <div className="card flex flex-col gap-0.5 p-3 text-xs text-text">
          <span className="text-sm font-bold">Lunch / Restaurant</span>
          <span>Menu: Grilled salmon</span>
          <span className="text-text-muted">Time: 12:30 – 13:30</span>
        </div>
      </div>
    </WeatherGlass>
  );
}

export function WeatherGallery({
  query,
}: {
  query: Record<string, string | string[] | undefined>;
}) {
  const show: Show = query.show === 'cover' || query.show === 'sky' ? query.show : 'plates';
  const single = parseWeatherOverride(query);
  if (single) {
    return (
      <main id="main" className="relative min-h-dvh">
        <WeatherScene
          state={single}
          {...sources(single, show)}
          live={<WeatherLive state={single} plate={show === 'plates'} />}
        />
        <Sample state={single} large />
      </main>
    );
  }
  const season = seasons.find((s) => s === query.season);
  const states = allSceneStates().filter((s) => !season || s.season === season);
  return (
    <main id="main" className="relative mx-auto flex max-w-7xl flex-col gap-6 p-4 sm:p-6">
      <div aria-hidden className="app-backdrop" />
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-extrabold text-text">Weather scenes</h1>
        <p className="text-sm text-text-muted">
          {states.length} states ·{' '}
          {show === 'plates'
            ? 'temporary Stockholm plates'
            : show === 'cover'
              ? 'cover photo, graded'
              : 'theme sky, graded'}
        </p>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-primary">
          <a href="?show=plates">Plates</a>
          <a href="?show=cover">Cover photo</a>
          <a href="?show=sky">Sky only</a>
          {seasons.map((s) => (
            <a key={s} href={`?show=${show}&season=${s}`}>
              {s}
            </a>
          ))}
        </nav>
      </header>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-6">
        {states.map((state) => {
          const id = `${state.condition}-${state.light}-${state.season}`;
          return (
            <li key={id} className="flex flex-col gap-1.5" data-state={id}>
              <a
                href={`?weather=${state.condition}&light=${state.light}&season=${state.season}&show=${show}`}
                className="relative isolate block aspect-[390/844] overflow-hidden rounded-card shadow-card"
                aria-label={`${state.condition}, ${state.light}, ${state.season}`}
              >
                <WeatherScene
                  state={state}
                  position="absolute"
                  {...sources(state, show)}
                  live={<WeatherLive state={state} plate={show === 'plates'} />}
                />
                <Sample state={state} />
                <span className="glass absolute end-2 top-2 grid size-12 place-items-center rounded-full text-sm font-extrabold text-text">
                  {state.tempC}°
                </span>
              </a>
              <span className="text-xs font-semibold text-text">
                {state.condition} · {state.light} · {state.season}
              </span>
              <span className="text-xs text-text-muted">{state.plate}</span>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
