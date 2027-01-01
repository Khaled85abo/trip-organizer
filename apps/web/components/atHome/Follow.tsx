'use client';

import { Check, Mail, WifiOff } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import {
  legInFocus,
  legPhases,
  legTimes,
  moduleArtKindOf,
  toLanguage,
  type FollowLeg,
  type FollowView,
  type LegPhase,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { PlayBubble } from '@/components/art/PlayBubble';
import { Button } from '@/components/ui/Button';
import { Field, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useFollow, useReaderZone } from '@/lib/atHome/useFollow';
import { cx } from '@/lib/cx';
import { cloud, errorKey } from '@/lib/parse/cloud';
import { flies, useLegName, useLegWhen, usePhaseWord } from './legWords';

type Leg = FollowLeg & { phase: LegPhase };

const artOf = (leg: Pick<FollowLeg, 'mode'>) => moduleArtKindOf('transport', { mode: leg.mode });

/**
 * What the people at home see (docs/plans/people-at-home.md, section 2): where
 * the journey stands, said in one calm sentence, then the others. The plan
 * says *should have*; only the member's own word turns it into *landed*.
 */
export function Follow({
  token,
  initial,
  ended = false,
  still = false,
}: {
  token: string;
  initial: FollowView | null;
  ended?: boolean;
  /** In the guide: what was recorded, and nothing newer. */
  still?: boolean;
}) {
  const t = useTranslations('follow');
  const now = useNow({ updateInterval: 30_000 });
  const timeZone = useReaderZone();
  const when = useLegWhen(timeZone);
  const { view, gone, offline } = useFollow(token, initial, { ended, still });

  if (gone)
    return (
      <div className="card flex flex-col items-center gap-2 p-8 text-center">
        <h1 className="text-2xl font-extrabold text-text">{t('goneTitle')}</h1>
        <p className="text-text-muted">{t('goneBody')}</p>
      </div>
    );
  if (!view)
    return (
      <p role="status" className="card p-8 text-center font-bold text-text-muted">
        {offline ? t('unreachable') : t('loading')}
      </p>
    );

  const legs = legPhases(view.legs, now);
  const focus = legInFocus(legs, now);
  return (
    <>
      <h1 className="text-center text-lg font-bold text-text-muted">
        {t('title', { name: view.name })}
      </h1>
      {focus ? <Now leg={focus} name={view.name} now={now} timeZone={timeZone} /> : null}
      {!legs.length ? (
        <div className="card flex flex-col items-center gap-3 p-8 text-center">
          <PlayBubble kind="plane" className="size-28" />
          <p className="text-xl font-extrabold text-text">{t('nothing')}</p>
          <p className="text-text-muted">{t('nothingBody')}</p>
        </div>
      ) : null}
      {offline ? (
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-text-muted">
          <WifiOff aria-hidden className="size-4" />
          {t('offline', { time: when.time(view.now) })}
        </p>
      ) : null}
      {legs.length > 1 ? <AllLegs legs={legs} timeZone={timeZone} /> : null}
      <FollowByEmail token={token} name={view.name} timeZone={timeZone} />
      <footer className="flex flex-col gap-1 px-2 text-center text-sm text-text-muted">
        {timeZone ? <p>{t('times', { zone: timeZone.replaceAll('_', ' ') })}</p> : null}
        <p>{t('what', { name: view.name })}</p>
      </footer>
    </>
  );
}

/** The journey that matters now: its picture, one sentence, and its two ends with the way between. */
function Now({
  leg,
  name,
  now,
  timeZone,
}: {
  leg: Leg;
  name: string;
  now: Date;
  timeZone: string | null;
}) {
  const t = useTranslations('follow');
  const format = useFormatter();
  const when = useLegWhen(timeZone);
  const named = useLegName()(leg);
  const { start, end } = legTimes(leg);
  const air = flies(leg);
  const over = leg.phase === 'past' || (leg.phase === 'arrived' && !isFresh(leg, now));

  const headline = (() => {
    switch (leg.phase) {
      case 'soon':
        return t(air ? 'fliesSoon' : 'leavesSoon', {
          name,
          when: format.relativeTime(new Date(start), now),
        });
      case 'onboard':
        return t('onboard', { name });
      case 'underway':
        return t(air ? 'inAir' : 'onWay');
      case 'due':
        return t(air ? 'dueAir' : 'due');
      case 'arrived':
        return over ? t('noMore') : t(air ? 'landed' : 'arrived', { name });
      case 'past':
        return t('noMore');
      default:
        return t('next', { when: when.day(start) });
    }
  })();
  const detail = (() => {
    switch (leg.phase) {
      case 'underway':
        return t('byPlan', { name });
      case 'due':
        return t('dueBody', { name });
      case 'arrived':
        return over ? null : t('saidSo', { name, time: when.time(leg.arrivedAt!) });
      default:
        return null;
    }
  })();
  const way =
    leg.phase === 'arrived' || leg.phase === 'due' || leg.phase === 'past'
      ? 1
      : end === null || +now <= start
        ? 0
        : Math.min(1, (+now - start) / (end - start));

  return (
    <section
      aria-labelledby="follow-now"
      className="card flex flex-col items-center gap-5 p-6 text-center sm:p-8"
    >
      <div className="relative">
        <PlayBubble kind={artOf(leg)} className="size-32" />
        {leg.phase === 'arrived' && !over ? (
          <span className="absolute -bottom-1 -end-1 grid size-11 place-items-center rounded-pill bg-success text-on-success shadow-card">
            <Check aria-hidden className="size-6" strokeWidth={3} />
          </span>
        ) : null}
      </div>
      <div role="status" className="flex flex-col gap-1">
        <h2 id="follow-now" className="text-3xl font-extrabold leading-tight text-text">
          {headline}
        </h2>
        {detail ? <p className="text-text-muted">{detail}</p> : null}
      </div>
      <div className="flex w-full flex-col gap-2">
        <p className="text-sm font-bold text-text-muted">
          <bdi>{named.what}</bdi>
          {over ? null : <> · {when.day(start)}</>}
        </p>
        <div className="flex items-start justify-between gap-4 text-start">
          <End place={leg.from} time={when.time(start)} />
          {end === null ? (
            <End place={leg.to} time="" end />
          ) : (
            <End place={leg.to} time={when.time(end)} end />
          )}
        </div>
        <div aria-hidden className="relative mt-3 h-1.5 rounded-pill bg-surface-sunken">
          <span
            className={cx(
              'absolute inset-y-0 start-0 rounded-pill',
              leg.phase === 'arrived' ? 'bg-success' : 'bg-primary',
            )}
            style={{ width: `${Math.round(way * 100)}%` }}
          />
        </div>
        {leg.delayMinutes ? (
          <p className="text-sm font-semibold text-text">
            {t('late', { minutes: leg.delayMinutes })}
          </p>
        ) : null}
      </div>
    </section>
  );
}

const HALF_DAY = 12 * 3_600_000;
const isFresh = (leg: Leg, now: Date) =>
  Boolean(leg.arrivedAt) && +now - Date.parse(leg.arrivedAt!) < HALF_DAY;

function End({ place, time, end = false }: { place: string | null; time: string; end?: boolean }) {
  return (
    <div className={cx('flex min-w-0 flex-1 flex-col', end && 'items-end text-end')}>
      <span className="min-h-8 text-2xl font-extrabold tabular-nums text-text">{time}</span>
      {place ? (
        <span className="text-sm text-text-muted [overflow-wrap:anywhere]">
          <bdi>{place}</bdi>
        </span>
      ) : null}
    </div>
  );
}

function AllLegs({ legs, timeZone }: { legs: Leg[]; timeZone: string | null }) {
  const t = useTranslations('follow');
  const when = useLegWhen(timeZone);
  const nameOf = useLegName();
  const phaseWord = usePhaseWord();
  return (
    <section aria-labelledby="follow-all" className="flex flex-col gap-3">
      <h2 id="follow-all" className="px-1 text-xl font-extrabold text-text">
        {t('all')}
      </h2>
      <ol className="card divide-y divide-border/70 px-4 py-1">
        {legs.map((leg) => {
          const { what, where } = nameOf(leg);
          return (
            <li key={leg.key} className="flex items-center gap-3 py-3">
              <Bubble tone={artTone(artOf(leg))} className="size-12 shrink-0">
                <ModuleArt kind={artOf(leg)} />
              </Bubble>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="font-bold text-text">
                    <bdi>{what}</bdi>
                  </span>
                  <span
                    className={cx(
                      'rounded-pill px-3 py-1 text-xs font-bold',
                      leg.phase === 'arrived'
                        ? 'bg-success/15 text-text'
                        : 'bg-surface-sunken text-text-muted',
                    )}
                  >
                    {phaseWord(leg, leg.phase)}
                  </span>
                </div>
                {where ? <span className="text-sm text-text">{where}</span> : null}
                <span className="text-sm text-text-muted">{when.span(leg)}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** For those who would rather be written to than look: they ask, and say yes again in their inbox. */
function FollowByEmail({
  token,
  name,
  timeZone,
}: {
  token: string;
  name: string;
  timeZone: string | null;
}) {
  const t = useTranslations('follow');
  const tr = useTranslations();
  const locale = useLocale();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'open' | 'busy' | 'sent'>('open');
  const [error, setError] = useState<unknown>(null);
  const ask = async () => {
    setState('busy');
    setError(null);
    try {
      await cloud('followEmail', {
        token,
        email: email.trim(),
        locale: toLanguage(locale),
        timeZone: timeZone ?? 'UTC',
      });
      setState('sent');
    } catch (err) {
      setError(err);
      setState('open');
    }
  };
  return (
    <section aria-labelledby="follow-email" className="card flex flex-col gap-3 p-5">
      <h2 id="follow-email" className="flex items-center gap-2 text-lg font-extrabold text-text">
        <Mail aria-hidden className="size-5 text-primary" />
        {t('mailTitle')}
      </h2>
      {state === 'sent' ? (
        <Notice tone="success">{t('mailSent')}</Notice>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <p className="text-text-muted">{t('mailBody', { name })}</p>
          <Field label={t('mailLabel')} hint={t('mailPrivacy')}>
            <TextInput
              type="email"
              required
              dir="ltr"
              maxLength={200}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
          <Button type="submit" variant="secondary" disabled={state === 'busy' || !email.trim()}>
            {t('mailAsk')}
          </Button>
        </form>
      )}
    </section>
  );
}
