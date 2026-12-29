'use client';

import { Sunrise, Sunset } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { Fragment, useState, type ReactNode } from 'react';
import { hourAt, pickText, type SceneState } from '@trip-organizer/shared';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/lib/cx';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { StepWeather } from '@/lib/weather/stepWeather';
import { WeatherIcon } from './WeatherIcon';

/**
 * The weather badge in the top-end corner of My Trip (docs/plans/weather-scenes.md,
 * 3.1 and 3.4): a frosted disc with the live icon over the temperature, for
 * the step in focus. A button: its name says the whole state, and it opens
 * the day's hourly forecast for the step's place. Typical weather (beyond the
 * forecast) is marked "≈". Light text only at night, on deeper glass.
 */
export function useConditionName() {
  const t = useTranslations('weather.condition');
  return (state: Pick<SceneState, 'condition' | 'light' | 'intensity'>) => {
    if (state.condition === 'clear' && state.light === 'night') return t('clearNight');
    if (state.condition === 'rain' || state.condition === 'snow') {
      if (state.intensity === 'light') return t(`${state.condition}Light`);
      if (state.intensity === 'heavy') return t(`${state.condition}Heavy`);
    }
    return t(state.condition);
  };
}

export function useTemperature() {
  const format = useFormatter();
  return (tempC: number, typical = false) => {
    // `+ 0` turns −0 into 0: −0.3 °C shows as 0 °C.
    const text = format.number(Math.round(tempC) + 0, {
      style: 'unit',
      unit: 'celsius',
      unitDisplay: 'short',
    });
    return typical ? `≈${text}` : text;
  };
}

export function WeatherBadge({
  state,
  weather,
  step,
  placeName,
  timeZone,
  listen,
}: {
  /** What to show; null while the weather loads. */
  state: SceneState | null;
  /** The step's hours, for the sheet (none for the development override). */
  weather: StepWeather | null;
  step: TimelineActivity | null;
  placeName: string;
  timeZone: string;
  /** On top of the sheet: what the place sounds like. */
  listen?: ReactNode;
}) {
  const t = useTranslations('weather');
  const format = useFormatter();
  const conditionName = useConditionName();
  const temperature = useTemperature();
  const [open, setOpen] = useState(false);

  if (!state) {
    return (
      <span
        role="status"
        aria-label={t('badgeLoading')}
        className="weather-badge glass grid size-[4.75rem] place-items-center rounded-full sm:size-[5.5rem]"
      >
        <span className="size-9 animate-pulse rounded-full bg-surface-sunken/70" />
      </span>
    );
  }
  const typical = state.source === 'typical';
  const values = {
    place: placeName,
    condition: conditionName(state),
    temperature: temperature(state.tempC),
  };
  // Without the step's hour (the development override) the name has no time.
  const label = weather
    ? t(typical ? 'badgeTypical' : 'badge', {
        ...values,
        time: format.dateTime(weather.at, { timeStyle: 'short', timeZone }),
      })
    : t('badgeNow', values);

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-disabled={!weather || undefined}
        onClick={() => weather && setOpen(true)}
        data-light={state.light}
        className={cx(
          'weather-badge flex size-[4.75rem] shrink-0 flex-col items-center justify-center gap-0.5 rounded-full sm:size-[5.5rem]',
          'transition-transform duration-150 active:scale-95 disabled:cursor-default',
        )}
      >
        <WeatherIcon
          condition={state.condition}
          light={state.light}
          className="size-9 sm:size-10"
        />
        {/* The bubble is white by day and blue by night in both colour modes: its ink is set in weather.css. */}
        <span className="text-[0.9375rem] font-extrabold leading-none tabular-nums sm:text-base">
          <bdi>{temperature(state.tempC, typical)}</bdi>
        </span>
      </button>
      {weather ? (
        <HourlySheet
          open={open}
          onOpenChange={setOpen}
          weather={weather}
          step={step}
          placeName={placeName}
          timeZone={timeZone}
          listen={listen}
        />
      ) : null}
    </>
  );
}

function HourlySheet({
  open,
  onOpenChange,
  weather,
  step,
  placeName,
  timeZone,
  listen,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weather: StepWeather;
  step: TimelineActivity | null;
  placeName: string;
  timeZone: string;
  listen?: ReactNode;
}) {
  const t = useTranslations('weather');
  const locale = useLocale();
  const format = useFormatter();
  const conditionName = useConditionName();
  const temperature = useTemperature();
  const { day } = weather;
  const source = weather.hour.source;
  const stepHour = hourAt(day.hours, weather.at);
  const clock = (iso: string | Date) =>
    format.dateTime(new Date(iso), { timeStyle: 'short', timeZone });
  const date = format.dateTime(weather.at, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  const sunEvents = [
    day.sunrise ? { at: Date.parse(day.sunrise), kind: 'sunrise' as const } : null,
    day.sunset ? { at: Date.parse(day.sunset), kind: 'sunset' as const } : null,
  ].filter((e): e is { at: number; kind: 'sunrise' | 'sunset' } => e !== null);
  // The sun's events after an hour, before the next; the first hour also takes any before it.
  const sunAfter = (i: number) =>
    sunEvents.filter((e) => {
      const next = day.hours[i + 1];
      const from = i === 0 ? -Infinity : Date.parse(day.hours[i]!.at);
      return e.at >= from && (!next || e.at < Date.parse(next.at));
    });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('sheetTitle', { place: placeName, date })}
      description={
        source === 'recorded'
          ? t('recorded')
          : source === 'typical'
            ? t('typical', {
                date: format.dateTime(weather.at, { day: 'numeric', month: 'long', timeZone }),
              })
            : undefined
      }
      closeLabel={t('close')}
      size="lg"
      footer={
        <p className="text-xs text-text-muted">
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            {t('attribution')}
          </a>
        </p>
      }
    >
      {listen}
      {day.hours.length ? (
        // Its own scroll area, reachable by keyboard (axe: scrollable-region-focusable).
        <div
          tabIndex={0}
          role="region"
          aria-label={t('hours')}
          className="max-h-[60dvh] overflow-y-auto rounded-control"
        >
          <table className="w-full border-separate border-spacing-y-1 text-sm">
            <thead className="sr-only">
              <tr>
                <th scope="col">{t('time')}</th>
                <th scope="col">{t('conditionColumn')}</th>
                <th scope="col">{t('temperature')}</th>
                <th scope="col">{t('rainChance')}</th>
                <th scope="col">{t('wind')}</th>
              </tr>
            </thead>
            <tbody>
              {day.hours.map((hour, i) => {
                const mine = hour === stepHour;
                return (
                  <Fragment key={hour.at}>
                    <tr
                      aria-current={mine ? 'time' : undefined}
                      className={cx(mine && 'bg-primary-soft/70 font-bold text-on-primary-soft')}
                    >
                      <th
                        scope="row"
                        className="rounded-s-control py-1.5 ps-2 text-start font-semibold tabular-nums"
                      >
                        {clock(hour.at)}
                        {mine && step ? (
                          <span className="block text-xs font-semibold">
                            {pickText(step.title, locale)}
                          </span>
                        ) : null}
                      </th>
                      <td className="py-1.5">
                        <span className="flex items-center gap-2">
                          <WeatherIcon
                            condition={hour.condition}
                            light={hour.isDay ? 'day' : 'night'}
                            live={false}
                            className="size-6 shrink-0"
                          />
                          <span className="truncate">
                            {conditionName({ ...hour, light: hour.isDay ? 'day' : 'night' })}
                          </span>
                        </span>
                      </td>
                      <td className="py-1.5 text-end font-bold tabular-nums">
                        <bdi>{temperature(hour.tempC, hour.source === 'typical')}</bdi>
                      </td>
                      <td className="py-1.5 text-end tabular-nums text-text-muted">
                        {hour.precipChance === null
                          ? ''
                          : format.number(hour.precipChance / 100, { style: 'percent' })}
                      </td>
                      <td className="rounded-e-control py-1.5 pe-2 text-end tabular-nums text-text-muted">
                        {hour.windMs === null
                          ? ''
                          : format.number(hour.windMs, {
                              style: 'unit',
                              unit: 'meter-per-second',
                              maximumFractionDigits: 0,
                            })}
                      </td>
                    </tr>
                    {sunAfter(i).map((e) => (
                      <tr key={e.kind} className="text-text-muted">
                        <td colSpan={5} className="py-1 ps-2">
                          <span className="flex items-center gap-2 text-xs font-semibold">
                            {e.kind === 'sunrise' ? (
                              <Sunrise aria-hidden className="size-4" />
                            ) : (
                              <Sunset aria-hidden className="size-4" />
                            )}
                            {t(e.kind, { time: clock(new Date(e.at)) })}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-text-muted">{t('noHours')}</p>
      )}
    </Dialog>
  );
}

/** The weather above the card in focus (design/Stockholm Adventure_ Six Weather Themes.png). */
export function WeatherPill({ weather }: { weather: StepWeather }) {
  const conditionName = useConditionName();
  const temperature = useTemperature();
  const { state } = weather;
  return (
    <span className="glass inline-flex items-center gap-1.5 rounded-pill py-1 pe-3 ps-1.5 text-sm text-text shadow-card">
      <WeatherIcon condition={state.condition} light={state.light} className="size-6" />
      <bdi className="font-extrabold tabular-nums">
        {temperature(state.tempC, state.source === 'typical')}
      </bdi>
      <span className="font-semibold">{conditionName(state)}</span>
    </span>
  );
}
