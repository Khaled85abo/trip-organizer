'use client';

import { ChevronDown, ChevronUp, Luggage } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { daysLeftUntil, pickText, type TripDoorView } from '@trip-organizer/shared';
import { useActionTitle } from '@/components/actions/ActionPanel';
import { activityArt, activityTone, ModuleArt } from '@/components/art/ModuleArt';
import { Bubble } from '@/components/art/Bubble';
import { MemberAvatar } from '@/components/chat/parts';
import { useTripWeather } from '@/components/weather/WeatherSceneProvider';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { SecureImage } from '@/components/ui/SecureImage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import {
  doorDate,
  doorDays,
  doorGrid,
  fillDoor,
  openedKey,
  readOpened,
  type DoorCount,
  type DoorFill,
} from '@/lib/doors/calendar';
import { useDirectory } from '@/lib/parse/media';
import { useTripDoors } from '@/lib/parse/quietHelpers';
import type { Timeline } from '@/lib/parse/timeline';
import { useLocal, writeLocal } from '@/lib/storage/local';
import { buildPoints, type Point } from '@/lib/trip/points';
import { stepWeather } from '@/lib/weather/stepWeather';

/**
 * The trip's advent calendar on My Trip (docs/plans/quiet-helpers.md, section
 * 7): a door for each of the last days before departure. An opened door shows
 * its piece of the cover photo; on the day of departure the picture is whole.
 * Once today's door is open it folds to one line.
 */
export function AdventCalendar({ timeline }: { timeline: Timeline }) {
  const now = useNow({ updateInterval: 60_000 });
  const { trip } = timeline;
  const count = trip.settings.doors;
  const daysLeft = daysLeftUntil(new Date(trip.startDate), trip.timeZone, now);
  if (!count || daysLeft < 0 || daysLeft > count || trip.status === 'archived') return null;
  return <Calendar timeline={timeline} count={count} daysLeft={daysLeft} now={now} />;
}

function Calendar({
  timeline,
  count,
  daysLeft,
  now,
}: {
  timeline: Timeline;
  count: DoorCount;
  daysLeft: number;
  now: Date;
}) {
  const t = useTranslations('doors');
  const tc = useTranslations('common');
  const format = useFormatter();
  const { trip, me } = timeline;
  const key = openedKey(me.userId, trip.id);
  const stored = useLocal(key);
  const opened = useMemo(() => readOpened(stored), [stored]);
  const { data: written, isPending } = useTripDoors(trip.id, { daysLeft });
  const [looking, setLooking] = useState<number | null>(null);
  // Folded once today's door is open; a door opened now keeps the picture in view.
  const [shown, setShown] = useState<boolean | null>(null);
  const expanded = shown ?? !opened.has(daysLeft);
  const { columns, rows } = doorGrid[count];
  // On the day itself the whole picture shows, whichever doors were passed by.
  const whole = daysLeft === 0 && opened.has(0);
  const heading = daysLeft ? t('daysLeft', { count: daysLeft }) : t('today');

  const open = (door: number) => {
    if (!opened.has(door)) writeLocal(key, JSON.stringify([...opened, door]));
    setShown(true);
    setLooking(door);
  };
  const dateOf = (door: number) =>
    format.dateTime(doorDate(trip.startDate, trip.timeZone, door), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    });

  return (
    <section
      aria-labelledby="doors-title"
      className="card bg-surface-raised/92 flex flex-col gap-3 p-4 sm:p-5"
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="doors-title" className="text-xl font-extrabold text-text">
            {heading}
          </h2>
          {expanded ? (
            <p className="text-sm text-text-muted">
              {opened.has(daysLeft) ? t('comeBack') : t('openToday')}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? t('fold') : t('unfold')}
          onClick={() => setShown(!expanded)}
          className="grid size-11 shrink-0 place-items-center rounded-pill text-text-muted hover:bg-text/8"
        >
          {expanded ? (
            <ChevronUp aria-hidden className="size-5" />
          ) : (
            <ChevronDown aria-hidden className="size-5" />
          )}
        </button>
      </div>
      {expanded ? (
        <div
          className="relative overflow-hidden rounded-control bg-primary-soft"
          style={{ aspectRatio: `${columns} / ${rows}` }}
        >
          {trip.cover ? (
            // Positioned here: SecureImage's own wrapper is always `relative`.
            <div className="absolute inset-0">
              <SecureImage
                objectClass="Trip"
                objectId={trip.id}
                variant="full"
                alt=""
                className="size-full"
              />
            </div>
          ) : (
            <Bubble tone="sky" className="absolute inset-0 m-auto h-full">
              <ModuleArt kind="sparkles" />
            </Bubble>
          )}
          <ol
            className="absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {doorDays(count).map((door) => {
              const isOpen = whole || opened.has(door);
              const come = door >= daysLeft;
              const date = dateOf(door);
              return (
                <li key={door} className={cx('flex', door === 0 && count === 10 && 'col-span-2')}>
                  <button
                    type="button"
                    disabled={!come}
                    onClick={() => open(door)}
                    aria-label={
                      !come
                        ? t('closed', { date })
                        : isOpen
                          ? t('lookAgain', { date })
                          : t('open', { date })
                    }
                    className={cx(
                      'grid flex-1 place-items-center text-xl font-extrabold outline-offset-[-4px] transition-colors',
                      isOpen
                        ? 'bg-transparent'
                        : door === daysLeft
                          ? 'bg-cta text-on-cta'
                          : come
                            ? 'bg-surface-raised text-primary ring-1 ring-inset ring-border-strong'
                            : 'bg-primary-soft text-on-primary-soft ring-1 ring-inset ring-border-strong/45',
                    )}
                  >
                    {isOpen ? null : door ? (
                      format.number(door)
                    ) : (
                      <Luggage aria-hidden className="size-6" />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
      <Dialog
        open={looking !== null}
        onOpenChange={(next) => !next && setLooking(null)}
        title={looking ? t('daysLeft', { count: looking }) : t('today')}
        closeLabel={tc('close')}
      >
        {looking === null ? null : isPending ? (
          <Skeleton className="h-32 rounded-control" />
        ) : (
          <Behind
            timeline={timeline}
            door={looking}
            daysLeft={daysLeft}
            count={count}
            now={now}
            written={written?.find((d) => d.daysLeft === looking)}
          />
        )}
      </Dialog>
    </section>
  );
}

/** What the organizers put there, or else something from the trip itself. */
function Behind({
  timeline,
  door,
  daysLeft,
  count,
  now,
  written,
}: {
  timeline: Timeline;
  door: number;
  daysLeft: number;
  count: DoorCount;
  now: Date;
  written: TripDoorView | undefined;
}) {
  const { trip } = timeline;
  const points = useMemo(() => buildPoints(timeline, now), [timeline, now]);
  const { data: weather } = useTripWeather(trip.id);
  const first = points.find((p) => p.joined && p.activity.status !== 'cancelled')?.activity;
  const arrival = first
    ? stepWeather(
        weather,
        {
          startAt: first.startAt,
          endAt: first.endAt,
          allDay: first.allDay,
          geo: trip.destinationGeo,
        },
        trip.destinationGeo,
        trip.timeZone,
        now,
      )
    : null;
  const fill = fillDoor({
    door,
    daysLeft,
    count,
    points,
    firstDayTempC: arrival?.hour.tempC ?? null,
    now,
  });
  return (
    <div className="flex flex-col gap-5">
      {written ? <Written tripId={trip.id} door={written} /> : null}
      {/* Departure day always says where to be and when. */}
      {!written || door === 0 ? <FromTheTrip timeline={timeline} fill={fill} /> : null}
    </div>
  );
}

function Written({ tripId, door }: { tripId: string; door: TripDoorView }) {
  const t = useTranslations('doors');
  const { data: cards } = useDirectory(tripId);
  const words = door.text ? (
    <p dir="auto" className="whitespace-pre-line text-lg leading-relaxed text-text">
      {door.text}
    </p>
  ) : null;
  if (door.kind === 'note' || !door.member) return words;
  const { id, name } = door.member;
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <MemberAvatar member={cards?.find((c) => c.id === id)} name={name} size="lg" />
      <p className="text-xl font-extrabold text-text">{t('meet', { name })}</p>
      {words}
      <Button asChild variant="secondary">
        <Link href={`/trips/${tripId}/directory`}>{t('toDirectory')}</Link>
      </Button>
    </div>
  );
}

function FromTheTrip({ timeline, fill }: { timeline: Timeline; fill: DoorFill }) {
  const t = useTranslations('doors');
  const locale = useLocale();
  const format = useFormatter();
  const actionTitle = useActionTitle();
  const { trip } = timeline;
  const at = (iso: string, day: boolean) =>
    format.dateTime(new Date(iso), {
      ...(day ? { weekday: 'long', day: 'numeric', month: 'long' } : {}),
      hour: 'numeric',
      minute: '2-digit',
      timeZone: trip.timeZone,
    });
  const step = (point: Point, line: ReactNode, children?: ReactNode) => (
    <div className="flex items-center gap-4">
      <Bubble tone={activityTone(point.activity)} className="size-20 shrink-0">
        <ModuleArt kind={activityArt(point.activity)} />
      </Bubble>
      <div className="flex min-w-0 flex-col items-start gap-1">
        <p className="text-text-muted">{line}</p>
        <Link
          href={`/trips/${trip.id}/activity/${point.activity.id}`}
          className="text-xl font-extrabold text-text underline-offset-4 hover:underline"
        >
          {pickText(point.activity.title, locale)}
        </Link>
        {children}
      </div>
    </div>
  );
  switch (fill.kind) {
    case 'first': {
      const { activity } = fill.point;
      return step(
        fill.point,
        activity.allDay ? t('firstStep') : t('seeYou', { time: at(activity.startAt, false) }),
        activity.location ? <p className="text-text">{activity.location.name}</p> : null,
      );
    }
    case 'ask': {
      const action = fill.point.actions.find((a) => a.id === fill.actionId);
      return step(
        fill.point,
        action
          ? t('closesSoon', {
              what: actionTitle(action, fill.point.activity),
              when: at(action.deadline!, true),
            })
          : t('lookForward'),
      );
    }
    case 'step':
      return step(
        fill.point,
        t('lookForward'),
        <p className="text-text">
          {format.dateTime(new Date(fill.point.activity.startAt), {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: trip.timeZone,
          })}
        </p>,
      );
    case 'weather':
      return <p className="text-lg text-text">{t('weather', { temp: Math.round(fill.tempC) })}</p>;
    case 'packing':
      return (
        <div className="flex flex-col items-start gap-3">
          <p className="text-lg text-text">{t('packing')}</p>
          <Button asChild variant="secondary">
            <Link href={`/trips/${trip.id}/packing`}>{t('toPacking')}</Link>
          </Button>
        </div>
      );
    case 'wait':
      return <p className="text-lg text-text">{t('wait')}</p>;
  }
}
