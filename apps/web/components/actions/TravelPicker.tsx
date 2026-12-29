'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Leaf, Minus, Plus, Users } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  enabledTravelWays,
  lightestWay,
  MAX_RIDE_SEATS,
  pickText,
  transportConfigSchema,
  type TransportConfig,
  type TravelChoice,
  type TravelWay,
} from '@trip-organizer/shared';
import { moduleArtKind, type ArtKind } from '@/components/art/ModuleArt';
import { AskForHelpButton } from '@/components/help/Help';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { IconButton } from '@/components/ui/IconButton';
import { Notice } from '@/components/ui/Notice';
import { RowArt } from '@/components/ui/RowCard';
import { cx } from '@/lib/cx';
import { useSendOrQueue } from '@/lib/offline/outbox';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { useParseSession } from '@/lib/parse/ParseSessionProvider';
import type { MyChoice, TimelineActivity } from '@/lib/parse/timeline';
import { route } from '@/lib/text/bidi';

interface Car {
  driverId: string;
  name: string;
  seats: number;
  taken: number;
  from?: string;
  mine: boolean;
  riders?: string[];
}
interface RideBoard {
  cars: Car[];
  looking: number;
  lookingNames?: string[];
}

const ridesKey = (activityId: string) => ['rides', activityId] as const;

/** The cars on a shared-ride leg. Others' choices are not readable, so this asks the server, and polls. */
function useRideBoard(activityId: string, enabled: boolean) {
  const { sessionToken } = useParseSession();
  return useQuery({
    queryKey: ridesKey(activityId),
    enabled,
    refetchInterval: 30_000,
    queryFn: () => cloud<RideBoard>('rideBoard', { activityId }, sessionToken),
  });
}

/** The art for each way: the leg's own vehicle for group transport. */
function wayArt(way: TravelWay, config: TransportConfig): ArtKind {
  if (way === 'rideshare') return 'car';
  if (way === 'own') return 'ticket';
  return moduleArtKind('transport', config);
}

/**
 * How a member travels a leg (docs/03-activity-modules.md#transport): the
 * group's transport, a shared ride (offer seats in your car, or join one),
 * or on their own with their own ticket, a guide one tap away. Members see
 * when choices close and what they get if they do not choose.
 */
export function TravelPicker({
  tripId,
  activity,
  choice,
  locked,
  defaulted,
  deadline,
  timeZone,
  onSaved,
}: {
  tripId: string;
  activity: TimelineActivity;
  choice: MyChoice | null;
  locked: boolean;
  defaulted: boolean;
  deadline: string | null;
  timeZone: string;
  onSaved: () => Promise<unknown> | void;
}) {
  const t = useTranslations('travel');
  const tr = useTranslations();
  const tm = useTranslations('transportModes');
  const locale = useLocale();
  const format = useFormatter();
  const sendOrQueue = useSendOrQueue();
  const queryClient = useQueryClient();
  const config = transportConfigSchema.parse(activity.config);
  const ways = enabledTravelWays(config);
  const lightest = lightestWay(config, ways);
  const saved = (choice?.kind === 'travel' ? choice.value : null) as TravelChoice | null;
  const [way, setWay] = useState<TravelWay | null>(saved?.way ?? null);
  const [driving, setDriving] = useState(Boolean(saved?.drive));
  const [seats, setSeats] = useState(saved?.drive?.seats ?? 3);
  const [from, setFrom] = useState(saved?.drive?.from ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const board = useRideBoard(activity.id, way === 'rideshare' || saved?.way === 'rideshare');

  const save = async (value: TravelChoice) => {
    setBusy(true);
    setError(null);
    try {
      // Without signal the choice waits in the outbox (docs/plans/offline.md, step 6).
      const outcome = await sendOrQueue('saveChoice', { activityId: activity.id, value }, tripId);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate?.(20);
      if (outcome === 'sent')
        await Promise.all([
          onSaved(),
          queryClient.invalidateQueries({ queryKey: ridesKey(activity.id) }),
        ]);
    } catch (err) {
      setError(tr(errorKey(err) as 'errors.GENERIC'));
    } finally {
      setBusy(false);
    }
  };

  const when = (iso: string) =>
    format.dateTime(new Date(iso), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone,
    });
  const vehicle = `${tm(config.mode)}${config.vehicle ? ` ${config.vehicle}` : ''}`;
  const wayName = (w: TravelWay) =>
    w === 'group' ? `${t('ways.group')} (${vehicle})` : t(`ways.${w}`);
  const fallback = config.travel.defaultWay;
  const myCar = board.data?.cars.find((c) => c.mine);
  const riding = board.data?.cars.find((c) => c.driverId === saved?.rideWith);

  const status = locked
    ? defaulted && saved
      ? t('defaulted', { way: wayName(saved.way) })
      : deadline
        ? t('closedAt', { when: when(deadline) })
        : t('closed')
    : deadline
      ? t('changeUntil', { when: when(deadline) })
      : t('changeAnytime');

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2" disabled={locked || busy}>
        <legend className="sr-only">{t('legend')}</legend>
        {ways.map((w) => {
          const chosen = saved?.way === w;
          return (
            <label
              key={w}
              className={cx(
                'flex cursor-pointer items-center gap-3 rounded-card p-3 ring-1 ring-inset transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
                way === w ? 'bg-primary-soft ring-primary' : 'bg-surface-raised ring-border',
                locked && 'cursor-default',
              )}
            >
              <input
                type="radio"
                name={`travel-${activity.id}`}
                checked={way === w}
                onChange={() => setWay(w)}
                className="sr-only"
              />
              <RowArt art={wayArt(w, config)} className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-text">{t(`ways.${w}`)}</span>
                <span className="block text-sm text-text-muted">
                  {w === 'group'
                    ? [
                        vehicle,
                        config.operator,
                        config.from?.name && config.to?.name
                          ? route([config.from.name, config.to.name], locale)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : t(`ways.${w}Hint`)}
                </span>
                {w === lightest ? (
                  <span className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-success">
                    <Leaf aria-hidden className="size-3.5" />
                    {t('lightest')}
                  </span>
                ) : null}
              </span>
              {chosen ? (
                <span className="shrink-0 rounded-pill bg-success/15 px-2 py-0.5 text-xs font-bold text-success">
                  {t('saved')}
                </span>
              ) : null}
              {/* The radio circle of the mock-up: filled with a check when picked. */}
              <span
                aria-hidden
                className={cx(
                  'grid size-6 shrink-0 place-items-center rounded-pill ring-2 ring-inset transition-colors',
                  way === w ? 'bg-primary text-on-primary ring-primary' : 'ring-border-strong/50',
                )}
              >
                {way === w ? <Check className="size-4" strokeWidth={3} /> : null}
              </span>
            </label>
          );
        })}
      </fieldset>

      {/* Group transport and an own ticket need nothing more than a confirmation. */}
      {way && way !== 'rideshare' && saved?.way !== way && !locked ? (
        <Button size="lg" disabled={busy} onClick={() => void save({ way })}>
          <Check aria-hidden className="size-4" strokeWidth={3} />
          {t('confirm')}
        </Button>
      ) : null}

      {way === 'rideshare' ? (
        <section className="flex flex-col gap-3 rounded-card bg-surface-raised p-3 ring-1 ring-inset ring-border/60">
          {config.travel.rideshareNote ? (
            <p className="text-sm text-text">{pickText(config.travel.rideshareNote, locale)}</p>
          ) : null}
          <div role="radiogroup" aria-label={t('rideRole')} className="flex gap-2">
            {([false, true] as const).map((d) => (
              <button
                key={String(d)}
                type="button"
                role="radio"
                aria-checked={driving === d}
                disabled={locked || busy}
                onClick={() => setDriving(d)}
                className={cx(
                  'flex-1 rounded-pill px-3 py-2 text-sm font-bold ring-1 ring-inset',
                  driving === d
                    ? 'bg-primary text-on-primary ring-primary'
                    : 'bg-surface text-text ring-border',
                )}
              >
                {d ? t('iDrive') : t('iNeedSeat')}
              </button>
            ))}
          </div>

          {driving ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold text-text">{t('seats')}</span>
                <IconButton
                  label={t('fewerSeats')}
                  icon={<Minus className="size-4" />}
                  disabled={locked || seats <= 1}
                  onClick={() => setSeats((n) => Math.max(1, n - 1))}
                />
                <span
                  aria-live="polite"
                  className="w-6 text-center text-lg font-extrabold text-text"
                >
                  {seats}
                </span>
                <IconButton
                  label={t('moreSeats')}
                  icon={<Plus className="size-4" />}
                  disabled={locked || seats >= MAX_RIDE_SEATS}
                  onClick={() => setSeats((n) => Math.min(MAX_RIDE_SEATS, n + 1))}
                />
              </div>
              <Field label={t('leavingFrom')} optional optionalLabel={t('optional')}>
                <TextInput
                  value={from}
                  maxLength={120}
                  onChange={(e) => setFrom(e.target.value)}
                  disabled={locked}
                />
              </Field>
              {myCar && seats < myCar.taken ? (
                <Notice tone="warning">{t('fewerThanRiders', { n: myCar.taken })}</Notice>
              ) : null}
              <Button
                disabled={locked || busy}
                onClick={() =>
                  void save({
                    way: 'rideshare',
                    drive: { seats, ...(from.trim() ? { from: from.trim() } : {}) },
                  })
                }
              >
                <Check aria-hidden className="size-4" />
                {saved?.drive ? t('updateCar') : t('offerSeats', { n: seats })}
              </Button>
              {myCar ? (
                <p className="text-sm text-text">
                  {myCar.riders?.length
                    ? t('yourRiders', {
                        names: myCar.riders.join(', '),
                        left: myCar.seats - myCar.taken,
                      })
                    : t('noRidersYet')}
                </p>
              ) : null}
              {board.data?.lookingNames?.length ? (
                <p className="text-sm text-text-muted">
                  {t('stillLooking', { names: board.data.lookingNames.join(', ') })}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {riding ? (
                <Notice tone="success">
                  {t('ridingWith', { name: riding.name })}
                  {riding.from ? ` · ${t('from', { place: riding.from })}` : ''}
                </Notice>
              ) : null}
              {board.data?.cars.filter((c) => !c.mine).length ? (
                <ul className="flex flex-col gap-2" aria-label={t('cars')}>
                  {board.data.cars
                    .filter((c) => !c.mine)
                    .map((car) => {
                      const left = car.seats - car.taken;
                      const mine = car.driverId === saved?.rideWith;
                      return (
                        <li
                          key={car.driverId}
                          className="flex items-center gap-3 rounded-card bg-surface p-2.5 ring-1 ring-inset ring-border/60"
                        >
                          <RowArt art="car" className="size-10" />
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold text-text">
                              {t('carOf', { name: car.name })}
                            </span>
                            <span className="block text-sm text-text-muted">
                              {car.from ? `${t('from', { place: car.from })} · ` : ''}
                              {t('seatsLeft', { n: left })}
                            </span>
                          </span>
                          {mine ? (
                            <span className="text-sm font-bold text-success">{t('joined')}</span>
                          ) : (
                            <Button
                              variant="secondary"
                              disabled={locked || busy || left <= 0}
                              onClick={() =>
                                void save({ way: 'rideshare', rideWith: car.driverId })
                              }
                            >
                              {t('join')}
                            </Button>
                          )}
                        </li>
                      );
                    })}
                </ul>
              ) : (
                <p className="text-sm text-text-muted">{t('noCars')}</p>
              )}
              {!saved || saved.way !== 'rideshare' || saved.drive || saved.rideWith ? (
                <Button
                  variant="ghost"
                  disabled={locked || busy}
                  onClick={() => void save({ way: 'rideshare' })}
                >
                  <Users aria-hidden className="size-4" />
                  {t('lookingForSeat')}
                </Button>
              ) : (
                <p className="text-sm text-text-muted">{t('youAreLooking')}</p>
              )}
            </div>
          )}
        </section>
      ) : null}

      {way === 'own' ? (
        <section className="flex flex-col gap-3 rounded-card bg-surface-raised p-3 ring-1 ring-inset ring-border/60">
          {config.travel.ownNote ? (
            <p className="text-sm text-text">{pickText(config.travel.ownNote, locale)}</p>
          ) : null}
          <p className="text-sm text-text-muted">{t('ownTicketHint')}</p>
          <div>
            <AskForHelpButton
              tripId={tripId}
              kind="ticket"
              activityId={activity.id}
              label={t('askGuide')}
            />
          </div>
        </section>
      ) : null}

      <Notice>{status}</Notice>
      {fallback && !saved && !locked ? (
        <p className="px-1 text-sm text-text-muted">
          {deadline
            ? t('defaultBy', { when: when(deadline), way: wayName(fallback) })
            : t('defaultAnyway', { way: wayName(fallback) })}
        </p>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}

/**
 * A leg members travel on their own, with nothing to choose: what to book,
 * and a guide one tap away. (With a choice, the picker shows the same.)
 */
export function OwnTicketInfo({
  tripId,
  activity,
}: {
  tripId: string;
  activity: TimelineActivity;
}) {
  const t = useTranslations('travel');
  const locale = useLocale();
  const parsed = transportConfigSchema.safeParse(activity.config);
  if (!parsed.success || activity.status === 'cancelled') return null;
  const config = parsed.data;
  if (!config.travel.own || enabledTravelWays(config).length > 1 || config.travel.rideshare)
    return null;
  return (
    <section className="card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <RowArt art="ticket" className="size-11" />
        <h3 className="text-lg font-extrabold text-text">{t('ownOnly')}</h3>
      </div>
      {config.travel.ownNote ? (
        <p className="text-sm text-text">{pickText(config.travel.ownNote, locale)}</p>
      ) : null}
      <p className="text-sm text-text-muted">{t('ownTicketHint')}</p>
      <div>
        <AskForHelpButton
          tripId={tripId}
          kind="ticket"
          activityId={activity.id}
          label={t('askGuide')}
        />
      </div>
    </section>
  );
}
