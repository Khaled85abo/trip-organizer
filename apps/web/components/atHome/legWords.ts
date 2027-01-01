'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { legTimes, type FollowLeg, type LegPhase } from '@trip-organizer/shared';
import { route } from '@/lib/text/bidi';

/** A journey in words, for the member and for those who follow (docs/plans/people-at-home.md). */
type Named = Pick<FollowLeg, 'mode' | 'from' | 'to' | 'number'>;
type Timed = Pick<FollowLeg, 'startAt' | 'endAt' | 'delayMinutes'>;

export function useLegName() {
  const tm = useTranslations('transportModes');
  const locale = useLocale();
  return (leg: Named) => ({
    /** Flight SK 1415 */
    what: [tm(leg.mode), leg.number].filter(Boolean).join(' '),
    /** Arlanda → Paris; empty when neither is told. */
    where: leg.from || leg.to ? route([leg.from ?? undefined, leg.to ?? undefined], locale) : '',
  });
}

/** When it runs, with the delay that is known, in one time zone. */
export function useLegWhen(timeZone: string | null) {
  const format = useFormatter();
  const day = { weekday: 'short', day: 'numeric', month: 'short' } as const;
  const time = { hour: 'numeric', minute: '2-digit' } as const;
  return {
    span: (leg: Timed) => {
      if (!timeZone) return '';
      const { start, end } = legTimes(leg);
      return end === null
        ? format.dateTime(start, { ...day, ...time, timeZone })
        : format.dateTimeRange(start, end, { ...day, ...time, timeZone });
    },
    time: (at: number | string) =>
      timeZone ? format.dateTime(new Date(at), { ...time, timeZone }) : '',
    day: (at: number | string) =>
      timeZone ? format.dateTime(new Date(at), { ...day, timeZone }) : '',
  };
}

export const flies = (leg: Pick<FollowLeg, 'mode'>) => leg.mode === 'flight';

/** The few words beside a journey in a list. */
export function usePhaseWord() {
  const t = useTranslations('follow.phase');
  return (leg: Pick<FollowLeg, 'mode'>, phase: LegPhase): string =>
    phase === 'arrived' && flies(leg) ? t('landed') : t(phase);
}
