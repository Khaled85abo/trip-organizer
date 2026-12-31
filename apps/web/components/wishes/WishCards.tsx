'use client';

import { Check, Heart } from 'lucide-react';
import { useNow, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  stepKinds,
  topWishes,
  utcToZonedDate,
  WISH_HAND,
  wishDeck,
  type StepKind,
  type StepKindId,
  type TripWishes,
} from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { activityArt, artTone, ModuleArt } from '@/components/art/ModuleArt';
import { PlayBubble } from '@/components/art/PlayBubble';
import { Sparks } from '@/components/art/Sparks';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Notice } from '@/components/ui/Notice';
import { PageHero, SectionHeading } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { cx } from '@/lib/cx';
import { useSaveWish, useTripWishes } from '@/lib/parse/playful';
import { useTimeline, type Timeline } from '@/lib/parse/timeline';
import { forgetPassed, setPassed, usePassed } from './passed';
import { SwipeDeck } from './SwipeDeck';

/**
 * Wish cards (docs/plans/playful-planning.md, section 5): before the trip each
 * member swipes through a few activities and gives hearts. The organizers see
 * how many hearts each has while they plan. What the group loved is shown only
 * after one's own first cards, so nobody follows the crowd; and when a wish
 * makes it into the plan, it says so.
 */
export function WishCards({ tripId }: { tripId: string }) {
  const t = useTranslations('wishes');
  const { data: timeline } = useTimeline(tripId);
  const { data: wishes, isPending } = useTripWishes(tripId);
  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!wishes) return <EmptyState title={t('loadError')} />;
  return <WishTable timeline={timeline} wishes={wishes} />;
}

function WishTable({ timeline, wishes }: { timeline: Timeline; wishes: TripWishes }) {
  const t = useTranslations('wishes');
  const now = useNow({ updateInterval: 60_000 });
  const { trip, me, activities } = timeline;
  const passed = usePassed(trip.id);
  const save = useSaveWish(trip.id);
  const [failed, setFailed] = useState(false);
  const closed = trip.status === 'archived' || new Date(trip.endDate) < now;

  const left = useMemo(
    () =>
      wishDeck({
        // By name and date, not by ids: the guide's demo trip deals the same cards after every seed.
        seed: `${me.displayName}:${trip.startDate}`,
        answered: new Set([...wishes.mine, ...passed]),
        month: Number(utcToZonedDate(new Date(trip.startDate), trip.timeZone).slice(5, 7)),
        latitude: trip.destinationGeo?.lat ?? null,
      }),
    [trip, me.displayName, wishes.mine, passed],
  );
  // The hand stays as it was dealt while it is played. The first one lies ready;
  // who comes back sees their hearts first, and deals the next hand themselves.
  const [hand, setHand] = useState<readonly StepKind[]>(() =>
    wishes.mine.length || passed.length ? [] : left.slice(0, WISH_HAND),
  );
  const [answers, setAnswers] = useState<readonly boolean[]>([]);
  const played = answers.length >= hand.length && hand.length > 0;
  const playing = !closed && hand.length > 0 && !played;
  const deal = (from: readonly StepKind[]) => {
    setHand(from.slice(0, WISH_HAND));
    setAnswers([]);
  };

  const give = (kind: StepKind, on: boolean) => {
    setFailed(false);
    save(kind.id as StepKindId, on).catch(() => setFailed(true));
  };
  const inPlan = useMemo(
    () => new Set(activities.filter((a) => a.status !== 'cancelled').map(activityArt)),
    [activities],
  );
  const mine = (stepKinds as readonly StepKind[]).filter((k) =>
    (wishes.mine as string[]).includes(k.id),
  );
  const favourites = topWishes(wishes.hearts, 8);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      {playing ? (
        // The game fits one screen of a phone: a small top, the rules under the buttons.
        <header className="flex items-center gap-3">
          <PlayBubble kind="magicHat" className="size-16 sm:size-20" />
          <div className="min-w-0">
            <h2 className="text-2xl font-extrabold leading-tight text-text sm:text-3xl">
              {t('title')}
            </h2>
            <p className="text-text-muted">{t('tagline')}</p>
          </div>
        </header>
      ) : (
        <PageHero art="magicHat" title={t('title')} tagline={t('tagline')} />
      )}
      {failed ? <Notice tone="danger">{t('saveError')}</Notice> : null}

      {closed ? (
        <p className="glass rounded-card px-4 py-3 text-text">{t('closed')}</p>
      ) : playing ? (
        <section className="-mt-4 flex flex-col gap-3">
          <SwipeDeck
            hand={hand}
            position={answers.length}
            answers={answers}
            onAnswer={(kind, yes) => {
              setAnswers((a) => [...a, yes]);
              if (yes) give(kind, true);
              else setPassed(trip.id, kind.id, true);
            }}
            onUndo={() => {
              const kind = hand[answers.length - 1];
              if (!kind) return;
              if (answers.at(-1)) give(kind, false);
              else setPassed(trip.id, kind.id, false);
              setAnswers((a) => a.slice(0, -1));
            }}
          />
          <p className="mx-auto max-w-md text-center text-sm text-text-muted">{t('intro')}</p>
        </section>
      ) : (
        <section className="idea-table flex flex-col items-center gap-3 rounded-card px-5 py-7 text-center">
          {played || !left.length ? (
            <span className="relative">
              <PlayBubble kind="gift" className="size-28" />
              {played ? <Sparks /> : null}
            </span>
          ) : (
            // A look at the cards that come next.
            <span aria-hidden className="mb-2 mt-3 flex -space-x-6">
              {left.slice(0, 3).map((kind, i) => (
                <Bubble
                  key={kind.id}
                  tone={artTone(kind.art)}
                  className={cx('size-24', i === 1 ? 'z-10 -translate-y-3' : '')}
                >
                  <ModuleArt kind={kind.art} live />
                </Bubble>
              ))}
            </span>
          )}
          {played ? (
            <>
              {/* The buttons that were pressed are gone: the screen reader goes on from here. */}
              <h3
                tabIndex={-1}
                ref={(el) => el?.focus({ preventScroll: true })}
                className="text-2xl font-extrabold text-text outline-none"
              >
                {t('done')}
              </h3>
              <p className="max-w-md text-text-muted">
                {t('doneBody', { count: answers.filter(Boolean).length })}
              </p>
            </>
          ) : null}
          {left.length ? (
            <Button onClick={() => deal(left)}>
              {t('more', { count: Math.min(WISH_HAND, left.length) })}
            </Button>
          ) : (
            <>
              <p className="max-w-md text-text-muted">{t('allSeen')}</p>
              {passed.length ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const again = (stepKinds as readonly StepKind[]).filter((k) =>
                      passed.includes(k.id),
                    );
                    forgetPassed(trip.id);
                    deal(again);
                  }}
                >
                  {t('restart')}
                </Button>
              ) : null}
            </>
          )}
        </section>
      )}

      {mine.length && !playing ? (
        <section aria-labelledby="my-wishes" className="flex flex-col gap-3">
          <SectionHeading
            id="my-wishes"
            title={t('mine')}
            hint={closed ? undefined : t('mineHint')}
          />
          <ul className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5">
            {mine.map((kind) => (
              <li key={kind.id}>
                <MyWish
                  kind={kind}
                  inPlan={inPlan.has(kind.art)}
                  onTakeBack={closed ? undefined : () => give(kind, false)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!playing ? (
        <section aria-labelledby="group-wishes" className="flex flex-col gap-3">
          <SectionHeading
            id="group-wishes"
            title={t('group')}
            hint={favourites.length ? t('groupHint', { count: wishes.people }) : t('groupEmpty')}
          />
          {favourites.length ? (
            <Favourites wishes={favourites} inPlan={inPlan} most={favourites[0]!.hearts} />
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

/** One of the member's own hearts; a tap takes it back. */
function MyWish({
  kind,
  inPlan,
  onTakeBack,
}: {
  kind: StepKind;
  inPlan: boolean;
  onTakeBack?: () => void;
}) {
  const t = useTranslations('wishes');
  const ts = useTranslations('steps');
  const name = ts(`kinds.${kind.id as 'zoo'}.name`);
  const look = (
    <>
      <span className="relative">
        <Bubble tone={artTone(kind.art)} className="size-20">
          <ModuleArt kind={kind.art} live />
        </Bubble>
        <span
          aria-hidden
          className="absolute -end-1 -top-1 grid size-7 place-items-center rounded-pill bg-[#e11d48] text-[#fff] shadow-card ring-2 ring-surface-raised"
        >
          <Heart className="size-4 fill-current" />
        </span>
      </span>
      <span className="text-sm font-bold leading-tight text-text">{name}</span>
      {inPlan ? <InPlan /> : null}
    </>
  );
  const shape = 'flex w-full flex-col items-center gap-2 rounded-card p-1 text-center';
  if (!onTakeBack) return <div className={shape}>{look}</div>;
  return (
    <button
      type="button"
      onClick={onTakeBack}
      aria-label={`${t('takeBack', { name })}${inPlan ? ` (${t('inPlan')})` : ''}`}
      className={cx(shape, 'transition-transform hover:scale-105 active:scale-95')}
    >
      {look}
    </button>
  );
}

function InPlan() {
  const t = useTranslations('wishes');
  return (
    <span className="inline-flex items-center gap-1 rounded-pill bg-success px-2 py-0.5 text-xs font-bold text-on-success">
      <Check aria-hidden className="size-3" strokeWidth={3.5} />
      {t('inPlan')}
    </span>
  );
}

/** The group's most loved, with how many hearts each has. Never whose. */
function Favourites({
  wishes,
  inPlan,
  most,
}: {
  wishes: { kind: StepKind; hearts: number }[];
  inPlan: ReadonlySet<string>;
  most: number;
}) {
  const ts = useTranslations('steps');
  return (
    <ol className="card flex flex-col gap-1 p-2 sm:p-3">
      {wishes.map(({ kind, hearts }) => (
        <li key={kind.id} className="flex items-center gap-3 rounded-card p-2">
          <Bubble tone={artTone(kind.art)} className="size-14">
            <ModuleArt kind={kind.art} live />
          </Bubble>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold leading-tight text-text">
              {ts(`kinds.${kind.id as 'zoo'}.name`)}
              {inPlan.has(kind.art) ? <InPlan /> : null}
            </p>
            <span aria-hidden className="h-2 overflow-hidden rounded-pill bg-surface-sunken">
              <span
                className="block h-full rounded-pill bg-[#f0507f]"
                style={{ width: `${Math.max(8, (hearts / most) * 100)}%` }}
              />
            </span>
          </div>
          <span className="inline-flex min-w-12 items-center justify-end gap-1 font-extrabold tabular-nums text-text">
            <span aria-hidden>{hearts}</span>
            <Heart aria-hidden className="size-4 fill-[#e11d48] text-[#e11d48]" />
            <span className="sr-only">{ts('hearts', { count: hearts })}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
