'use client';

import { useLocale } from 'next-intl';
import type { ReactNode } from 'react';
import { pickText } from '@trip-organizer/shared';
import { ChatButton } from '@/components/chat/ChatButton';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useRegisterWeatherScene } from '@/lib/weather/sceneShown';
import type { StepWeather } from '@/lib/weather/stepWeather';
import { WeatherBadge, WeatherPill } from './WeatherBadge';
import { WeatherLive } from './WeatherLive';
import { WeatherGlass, WeatherScene } from './WeatherScene';
import { useWeatherScene } from './WeatherSceneProvider';

/**
 * My Trip's chrome when it has weather (docs/plans/weather-scenes.md, 3.1):
 * the trip header gives way to the bell and the chat (top-start, glass
 * buttons) and the weather badge (top-end); the trip's name stays as a hidden heading. The
 * layout's header and cover are server components, so these switch them by
 * route; every other screen keeps them as they are.
 */
export function TripHeaderSwitch({ header }: { header: ReactNode }) {
  const scene = useWeatherScene();
  const locale = useLocale();
  if (!scene?.active || !scene.trip) return <>{header}</>;
  const { trip, step } = scene;
  return (
    <div className="flex items-start justify-between gap-3">
      <h1 className="sr-only">{pickText(trip.title, locale)}</h1>
      <div className="flex items-center gap-2">
        <NotificationBell className="glass size-10" align="start" />
        <ChatButton tripId={trip.id} className="glass size-10" />
      </div>
      <WeatherBadge
        state={scene.badge}
        weather={scene.weather}
        step={step}
        placeName={step?.location?.name ?? trip.destination ?? ''}
        timeZone={trip.timeZone}
      />
    </div>
  );
}

/** The weather scene in place of the cover photo on My Trip. */
export function TripBackdropSwitch({ backdrop }: { backdrop: ReactNode }) {
  const scene = useWeatherScene();
  const shown = Boolean(scene?.active && scene.state);
  useRegisterWeatherScene(shown);
  if (!scene || !shown || !scene.state) return <>{backdrop}</>;
  return (
    <WeatherScene
      state={scene.state}
      plateSrc={scene.plateSrc}
      coverSrc={scene.coverSrc}
      live={<WeatherLive state={scene.state} plate={Boolean(scene.plateSrc)} />}
    />
  );
}

/** Tints the Journey's cards and pills for the scene's state. */
export function JourneyGlass({ children }: { children: ReactNode }) {
  const scene = useWeatherScene();
  return <WeatherGlass state={scene?.active ? scene.state : null}>{children}</WeatherGlass>;
}

/** The weather pill above a step's card, when its weather is known. */
export function StepWeatherPill({ weather }: { weather: StepWeather | null }) {
  if (!weather) return null;
  return (
    <span className="pointer-events-none absolute bottom-full start-0 mb-2 flex">
      <WeatherPill weather={weather} />
    </span>
  );
}
