'use client';

import { MapPin } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import {
  isStepArt,
  pickText,
  type BigScreenStep,
  type BigScreenView,
  type SceneState,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { useConditionName, useTemperature } from '@/components/weather/WeatherBadge';
import { WeatherIcon } from '@/components/weather/WeatherIcon';
import { daysUntil, screenDay } from '@/lib/bigScreen/day';
import { cx } from '@/lib/cx';

const artOf = (step: BigScreenStep): ArtKind => (isStepArt(step.art) ? step.art : 'sparkles');

/** Now, next and the day's steps, in sizes that follow the screen (`vmin`), not the reader's hand. */
export function ScreenDayView({
  view,
  now,
  weather,
}: {
  view: BigScreenView;
  now: Date;
  weather: SceneState | null;
}) {
  const t = useTranslations('bigScreen');
  const locale = useLocale();
  const format = useFormatter();
  const conditionName = useConditionName();
  const temperature = useTemperature();
  const { trip } = view;
  const tz = trip.timeZone;
  const time = (iso: string | Date) =>
    format.dateTime(new Date(iso), { hour: 'numeric', minute: '2-digit', timeZone: tz });
  const day = screenDay(view.days, now, tz);
  const startOf = (step: BigScreenStep) => (step.allDay ? t('allDay') : time(step.startAt));
  // One width for the column, whatever the language's clock (14:30, 2:30 PM).
  const timeWidth = Math.max(5, ...(day?.rows ?? []).map((r) => startOf(r.step).length)) + 0.5;
  const lead = day?.now ?? day?.next ?? null;
  const after = day?.now ? day.next : null;
  const wait = daysUntil(trip.startDate, now, tz);
  const dateOf = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });

  return (
    <div className="absolute inset-0 grid grid-cols-1 grid-rows-[auto_1fr] gap-[3vmin] p-[4vmin]">
      <header className="flex items-start justify-between gap-[3vmin]">
        <div className="card bg-surface-raised/92 min-w-0 px-[3vmin] py-[2vmin]">
          <p className="line-clamp-2 pb-[0.08em] text-[4.6vmin] font-extrabold leading-tight text-text">
            {trip.emoji ? <span aria-hidden>{trip.emoji} </span> : null}
            <bdi>{pickText(trip.title, locale)}</bdi>
          </p>
          <p className="text-[2.6vmin] text-text-muted">
            {wait > 0
              ? t('startsIn', { days: wait })
              : format.dateTime(now, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  timeZone: tz,
                })}
          </p>
        </div>
        <div className="card bg-surface-raised/92 flex shrink-0 items-center gap-[2.5vmin] px-[3vmin] py-[2vmin]">
          {weather ? (
            <span className="flex items-center gap-[1vmin]">
              <WeatherIcon
                condition={weather.condition}
                light={weather.light}
                className="size-[7vmin]"
              />
              <span className="sr-only">{conditionName(weather)}</span>
              <span className="text-[4vmin] font-bold text-text">
                {temperature(weather.tempC, weather.source === 'typical')}
              </span>
            </span>
          ) : null}
          <time className="text-[7vmin] font-extrabold leading-[1.1] tabular-nums text-text">
            {time(now)}
          </time>
        </div>
      </header>

      {day ? (
        <div className="grid min-h-0 grid-cols-1 content-end gap-[3vmin] landscape:grid-cols-[1.05fr_1fr]">
          {lead ? (
            <section className="card bg-surface-raised/92 flex flex-col justify-center gap-[2vmin] self-end p-[4vmin]">
              <div className="flex items-center gap-[4vmin]">
                <Bubble tone={artTone(artOf(lead))} active className="size-[26vmin] shrink-0">
                  <ModuleArt kind={artOf(lead)} live />
                </Bubble>
                <div className="flex min-w-0 flex-col gap-[1vmin]">
                  <p className="text-[3vmin] font-extrabold text-primary">
                    {day.now ? t('now') : day.isToday ? t('next') : dateOf(day.date)}
                  </p>
                  <h2 className="line-clamp-3 pb-[0.14em] text-[6vmin] font-extrabold leading-[1.12] text-text">
                    <bdi>{pickText(lead.title, locale)}</bdi>
                  </h2>
                  <p className="text-[3.6vmin] font-bold tabular-nums text-text">
                    {lead.allDay
                      ? t('allDay')
                      : lead.endAt
                        ? format.dateTimeRange(new Date(lead.startAt), new Date(lead.endAt), {
                            hour: 'numeric',
                            minute: '2-digit',
                            timeZone: tz,
                          })
                        : time(lead.startAt)}
                  </p>
                  <Late step={lead} />
                  {lead.place ? (
                    <p className="flex items-center gap-[1vmin] text-[3vmin] text-text-muted">
                      <MapPin aria-hidden className="size-[3vmin] shrink-0" />
                      <bdi className="truncate">{lead.place}</bdi>
                    </p>
                  ) : null}
                </div>
              </div>
              {after ? (
                <p className="border-t border-border pt-[2vmin] text-[3.2vmin] text-text">
                  <span className="font-extrabold text-primary">{t('next')}</span>{' '}
                  <span className="font-bold tabular-nums">{time(after.startAt)}</span>{' '}
                  <bdi>{pickText(after.title, locale)}</bdi>
                </p>
              ) : null}
            </section>
          ) : (
            <section className="card bg-surface-raised/92 self-end p-[4vmin]">
              <p className="text-[5vmin] font-extrabold text-text">{t('dayDone')}</p>
            </section>
          )}
          <ol className="card bg-surface-raised/92 flex flex-col justify-center self-end px-[3vmin] py-[2vmin] portrait:order-last">
            {day.rows.map(({ step, phase }) => (
              <li
                key={step.id}
                aria-current={phase === 'now' ? 'step' : undefined}
                className={cx(
                  'flex items-center gap-[2vmin] border-b border-border/60 py-[1.4vmin] text-[3.2vmin] last:border-0',
                  phase === 'past' && 'opacity-55',
                )}
              >
                <span
                  className="shrink-0 whitespace-nowrap font-bold tabular-nums text-text-muted"
                  style={{ width: `${timeWidth}ch` }}
                >
                  {startOf(step)}
                </span>
                <span
                  className={cx(
                    'min-w-0 flex-1 truncate',
                    phase === 'now' ? 'font-extrabold text-primary' : 'text-text',
                  )}
                >
                  <bdi>{pickText(step.title, locale)}</bdi>
                </span>
                <Late step={step} />
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <section className="card bg-surface-raised/92 self-end justify-self-start p-[4vmin]">
          <p className="text-[5vmin] font-extrabold text-text">
            {wait > 0 ? t('planComes') : t('nothingMore')}
          </p>
        </section>
      )}
    </div>
  );
}

function Late({ step }: { step: BigScreenStep }) {
  const t = useTranslations('journey');
  if (!step.delayMinutes) return null;
  return (
    <span className="w-fit shrink-0 rounded-pill bg-accent px-[1.6vmin] py-[0.4vmin] text-[2.4vmin] font-bold text-on-accent">
      {t('delay', { minutes: step.delayMinutes })}
    </span>
  );
}
