'use client';

import { Heart, Undo2, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type PointerEvent } from 'react';
import type { StepKind } from '@trip-organizer/shared';
import { Bubble } from '@/components/art/Bubble';
import { artTone, ModuleArt } from '@/components/art/ModuleArt';
import { Sparks } from '@/components/art/Sparks';
import { cx } from '@/lib/cx';

/** How far a card is pulled before letting go sends it off. */
const ENOUGH = 88;
/** A quick flick counts too, in pixels per millisecond. */
const FLICK = 0.55;

/**
 * A hand of wish cards: swipe right for a heart, left for not this time, or
 * use the two buttons (or the arrow keys). Right means yes in every language:
 * the hand knows no reading direction. The last answer can be taken back.
 */
export function SwipeDeck({
  hand,
  position,
  answers,
  onAnswer,
  onUndo,
}: {
  hand: readonly StepKind[];
  /** Which card is on top; those before it are answered. */
  position: number;
  /** The answers so far, in order. */
  answers: readonly boolean[];
  onAnswer: (kind: StepKind, yes: boolean) => void;
  onUndo: () => void;
}) {
  const t = useTranslations('wishes');
  const ts = useTranslations('steps');
  const locale = useLocale();
  const name = (kind: StepKind) => ts(`kinds.${kind.id as 'zoo'}.name`);
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; at: number } | null>(null);
  /** The card flying off, and where to. */
  const [away, setAway] = useState<{ id: string; yes: boolean } | null>(null);
  const [undone, setUndone] = useState(0);

  const top = hand[position];
  const hearts = answers.filter(Boolean).length;
  const before = position > 0 ? hand[position - 1] : undefined;
  const said = before
    ? t(answers[position - 1] ? 'gaveHeart' : 'passed', { name: name(before) })
    : '';

  /** Moves the card with the finger, without a render: transform and two stamps. */
  const pull = (x: number) => {
    const el = card.current;
    if (!el) return;
    el.style.setProperty('--x', `${x}px`);
    el.style.setProperty('--turn', `${Math.max(-16, Math.min(16, x / 16))}deg`);
    el.style.setProperty('--yes', String(Math.max(0, Math.min(1, x / ENOUGH))));
    el.style.setProperty('--no', String(Math.max(0, Math.min(1, -x / ENOUGH))));
  };
  const answer = (yes: boolean) => {
    if (!top) return;
    drag.current = null;
    setAway({ id: top.id, yes });
    onAnswer(top, yes);
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !e.isPrimary) return;
    drag.current = { id: e.pointerId, x: e.clientX, at: e.timeStamp };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.removeAttribute('data-free');
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) pull(e.clientX - drag.current.x);
  };
  const letGo = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const from = drag.current;
    if (from?.id !== e.pointerId) return;
    drag.current = null;
    const x = e.clientX - from.x;
    const speed = x / Math.max(1, e.timeStamp - from.at);
    if (!cancelled && (Math.abs(x) > ENOUGH || (Math.abs(speed) > FLICK && Math.abs(x) > 24)))
      return answer(x > 0);
    e.currentTarget.setAttribute('data-free', '');
    pull(0);
  };

  return (
    <div
      role="group"
      aria-label={t('title')}
      className="flex flex-col items-center gap-4"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') answer(true);
        else if (e.key === 'ArrowLeft') answer(false);
        else return;
        e.preventDefault();
      }}
    >
      <div aria-hidden className="flex items-center gap-1.5" dir="ltr">
        {hand.map((kind, i) => (
          <span
            key={kind.id}
            className={cx(
              'h-2 rounded-pill transition-all duration-300',
              i === position ? 'w-6 bg-primary' : 'w-2',
              i < position && (answers[i] ? 'bg-[#e11d48]' : 'bg-text-muted/50'),
              i > position && 'bg-border',
            )}
          />
        ))}
      </div>
      <p role="status" className="sr-only">
        {said}{' '}
        {top
          ? `${t('progress', { n: position + 1, total: hand.length })}: ${name(top)}. ${ts(`kinds.${top.id as 'zoo'}.description`)}`
          : ''}
      </p>

      <div
        className="relative h-[clamp(15rem,calc(100dvh-29rem),23rem)] w-full max-w-[19rem]"
        dir="ltr"
      >
        {hand
          .map((kind, i) => ({ kind, n: i - position }))
          .filter(({ kind, n }) => (n >= 0 && n < 3) || (n < 0 && away?.id === kind.id))
          .reverse()
          .map(({ kind, n }) => {
            const flying = n < 0;
            return (
              <div
                key={`${kind.id}-${undone}`}
                className={cx('wish-under absolute inset-0', flying && 'z-10')}
                style={{ '--n': Math.max(0, n) } as React.CSSProperties}
              >
                <div
                  ref={n === 0 ? card : undefined}
                  data-tone={artTone(kind.art)}
                  data-away={flying || undefined}
                  onPointerDown={n === 0 ? onDown : undefined}
                  onPointerMove={n === 0 ? onMove : undefined}
                  onPointerUp={n === 0 ? (e) => letGo(e, false) : undefined}
                  onPointerCancel={n === 0 ? (e) => letGo(e, true) : undefined}
                  onAnimationEnd={(e) =>
                    flying && e.target === e.currentTarget
                      ? setAway((a) => (a?.id === kind.id ? null : a))
                      : undefined
                  }
                  style={
                    flying
                      ? ({
                          '--to': away?.yes ? '135%' : '-135%',
                          '--to-turn': away?.yes ? '20deg' : '-20deg',
                          [away?.yes ? '--yes' : '--no']: 1,
                        } as React.CSSProperties)
                      : undefined
                  }
                  className={cx(
                    'wish-card wish-face relative flex h-full w-full flex-col items-center justify-center gap-2.5 overflow-hidden rounded-[2rem] px-6 py-5 text-center shadow-raised',
                    n === 0 && 'cursor-grab active:cursor-grabbing',
                  )}
                >
                  <span className="rounded-pill bg-surface-raised/75 px-3 py-1 text-xs font-bold text-text">
                    {ts(`categories.${kind.category}`)}
                  </span>
                  <Bubble
                    tone={artTone(kind.art)}
                    className="aspect-square min-h-0 flex-1 max-h-44"
                  >
                    <ModuleArt kind={kind.art} live={n === 0} />
                  </Bubble>
                  <div className="flex flex-col gap-1" dir="auto" lang={locale}>
                    <p className="text-2xl font-extrabold leading-tight text-text">{name(kind)}</p>
                    <p className="text-sm leading-snug text-text">
                      {ts(`kinds.${kind.id as 'zoo'}.description`)}
                    </p>
                  </div>
                  <span
                    className="wish-stamp absolute start-5 top-5 grid size-16 place-items-center rounded-pill bg-[#e11d48] text-[#fff] shadow-raised"
                    style={{ '--shown': 'var(--yes, 0)' } as React.CSSProperties}
                  >
                    <Heart className="size-8 fill-current" />
                  </span>
                  <span
                    className="wish-stamp absolute end-5 top-5 grid size-16 place-items-center rounded-pill bg-text-muted text-surface-raised shadow-raised"
                    style={{ '--shown': 'var(--no, 0)', '--tilt': '12deg' } as React.CSSProperties}
                  >
                    <X className="size-8" strokeWidth={3} />
                  </span>
                </div>
              </div>
            );
          })}
        {hearts && answers.at(-1) ? <Sparks key={hearts} className="z-20" /> : null}
      </div>

      <div className="flex items-start justify-center gap-6" dir="ltr">
        <AnswerButton label={t('no')} onClick={() => answer(false)}>
          <span className="grid size-16 place-items-center rounded-pill bg-surface-raised text-text-muted shadow-raised ring-1 ring-inset ring-border/70">
            <X aria-hidden className="size-8" strokeWidth={2.6} />
          </span>
        </AnswerButton>
        <button
          type="button"
          onClick={() => {
            setAway(null);
            setUndone((n) => n + 1);
            onUndo();
          }}
          disabled={position === 0}
          aria-label={t('undo')}
          title={t('undo')}
          className="mt-2 grid size-12 place-items-center rounded-pill bg-surface-raised text-text shadow-card ring-1 ring-inset ring-border/70 transition-opacity disabled:opacity-35"
        >
          <Undo2 aria-hidden className="size-5" />
        </button>
        <AnswerButton label={t('yes')} onClick={() => answer(true)}>
          <span className="grid size-16 place-items-center rounded-pill bg-[#e11d48] text-[#fff] shadow-raised">
            <Heart aria-hidden className="size-8 fill-current" />
          </span>
        </AnswerButton>
      </div>
      <p className="text-center text-sm text-text-muted">{t('swipeHint')}</p>
    </div>
  );
}

function AnswerButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-24 flex-col items-center gap-2 rounded-card text-center"
    >
      <span className="transition-transform duration-150 group-hover:scale-105 group-active:scale-90">
        {children}
      </span>
      <span dir="auto" className="text-sm font-bold leading-tight text-text">
        {label}
      </span>
    </button>
  );
}
