'use client';

import { Check, Play, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Switch } from '@/components/ui/Field';
import { PageHero } from '@/components/ui/PageHero';
import { SecureImage } from '@/components/ui/SecureImage';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { cx } from '@/lib/cx';
import {
  choicesFor,
  isRight,
  nextFace,
  readScores,
  ROUND_SECONDS,
  scored,
  type Face,
} from '@/lib/nameGame/game';
import { useNameGame, type NameGameState } from '@/lib/nameGame/useNameGame';
import { readLocal, writeLocal } from '@/lib/storage/local';

/** How long an answer stays before the next face while the clock runs. */
const SHOW_RIGHT_MS = 700;
const SHOW_WRONG_MS = 2200;

interface Round {
  face: Face;
  names: string[];
  /** Already chosen, so its picture is there when its turn comes. */
  upNext: Face | null;
  picked: string | null;
  right: number;
  asked: number;
  /** The faces answered wrong this round, to look at once more. */
  missed: Face[];
}

/**
 * The name game (docs/plans/quiet-helpers.md, section 4): a face from who's
 * who and four names, for a minute, or without the clock. Nobody else sees
 * how it goes.
 */
export function NameGame({ tripId }: { tripId: string }) {
  const t = useTranslations('nameGame');
  const game = useNameGame(tripId);
  const [timed, setTimed] = useState(true);
  const [round, setRound] = useState<Round | null>(null);
  const [over, setOver] = useState(false);

  if (!game) return <Skeleton className="h-96 rounded-card" />;
  const { faces, known } = game;
  const directory = `/trips/${tripId}/directory`;
  if (!game.on || !faces.length)
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-5">
        <PageHero art="people" title={t('title')} tagline={t('tagline')} />
        <EmptyState
          title={game.on ? t('tooFew') : t('off')}
          body={game.on ? t('tooFewBody') : undefined}
        >
          <Button asChild variant="secondary">
            <Link href={directory}>{t('toDirectory')}</Link>
          </Button>
        </EmptyState>
      </div>
    );

  const start = () => {
    const face = nextFace(faces, game.scores, []);
    if (!face) return;
    setRound({
      face,
      names: choicesFor(face, faces),
      upNext: nextFace(faces, game.scores, [face.id]),
      picked: null,
      right: 0,
      asked: 0,
      missed: [],
    });
    setOver(false);
  };

  if (round && !over)
    return (
      <Playing
        game={game}
        round={round}
        timed={timed}
        onRound={setRound}
        onOver={() => setOver(true)}
      />
    );

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <PageHero art="people" title={t('title')} tagline={t('tagline')} />
      {round ? (
        <section aria-labelledby="names-result" className="card flex flex-col gap-3 p-4 sm:p-5">
          <h3 id="names-result" role="status" className="text-xl font-extrabold text-text">
            {t('result', { right: round.right, asked: round.asked })}
          </h3>
          {round.missed.length ? (
            <>
              <p className="text-text-muted">{t('lookAgain')}</p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {round.missed.map((f) => (
                  <li key={f.id} className="flex min-w-0 flex-col items-center gap-2 text-center">
                    <FacePhoto face={f} alt="" className="size-20" />
                    <span dir="auto" className="w-full break-words font-semibold text-text">
                      {f.name}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      <section className="card flex flex-col gap-4 p-4 sm:p-5">
        <KnownFaces known={known} total={faces.length} />
        <Switch
          checked={timed}
          onChange={setTimed}
          label={t('clock')}
          description={t('clockHint')}
        />
        <Button size="lg" onClick={start}>
          <Play aria-hidden className="size-5 rtl:-scale-x-100" />
          {round ? t('again') : t('start')}
        </Button>
        <p className="text-sm text-text-muted">{t('private')}</p>
      </section>
      <Button asChild variant="ghost" className="w-fit self-center">
        <Link href={directory}>{t('toDirectory')}</Link>
      </Button>
    </div>
  );
}

/** "You know 31 of 45 faces", with a bar; also on who's who. */
export function KnownFaces({ known, total }: { known: number; total: number }) {
  const t = useTranslations('nameGame');
  return (
    <div className="flex flex-col gap-2">
      <p className="font-bold text-text">{t('known', { known, total })}</p>
      <span aria-hidden className="block h-2 overflow-hidden rounded-pill bg-surface-sunken">
        <span
          className="block h-full rounded-pill bg-primary"
          style={{ width: `${total ? (known / total) * 100 : 0}%` }}
        />
      </span>
    </div>
  );
}

function FacePhoto({ face, alt, className }: { face: Face; alt: string; className?: string }) {
  return (
    <SecureImage
      objectClass="TripMember"
      objectId={face.id}
      variant="full"
      alt={alt}
      // Never the initials: they would give the name away.
      fallback={<span className={cx('block rounded-card bg-surface-sunken', className)} />}
      className={cx('shrink-0 rounded-card shadow-card', className)}
    />
  );
}

function Playing({
  game,
  round,
  timed,
  onRound,
  onOver,
}: {
  game: NameGameState;
  round: Round;
  timed: boolean;
  onRound: (round: Round) => void;
  onOver: () => void;
}) {
  const t = useTranslations('nameGame');
  const { faces, storageKey } = game;
  const { face, picked } = round;
  const [left, setLeft] = useState(ROUND_SECONDS);

  // The clock stands still while an answer is shown, so reading a name costs nothing.
  const running = timed && picked === null;
  useEffect(() => {
    if (!running || left <= 0) return;
    const id = setTimeout(() => (left <= 1 ? onOver() : setLeft(left - 1)), 1000);
    return () => clearTimeout(id);
  }, [running, left, onOver]);

  const pick = (name: string) => {
    if (picked !== null) return;
    const right = isRight(face, name);
    // Read again rather than from the render: another tab may have played too.
    const scores = scored(readScores(readLocal(storageKey)), face.id, right);
    writeLocal(storageKey, JSON.stringify(scores));
    onRound({
      ...round,
      picked: name,
      asked: round.asked + 1,
      right: round.right + (right ? 1 : 0),
      missed:
        right || round.missed.some((f) => f.id === face.id)
          ? round.missed
          : [...round.missed, face],
    });
  };

  const goOn = () => {
    const next = round.upNext ?? face;
    onRound({
      ...round,
      face: next,
      names: choicesFor(next, faces),
      upNext: nextFace(faces, game.scores, [next.id, face.id]),
      picked: null,
    });
  };
  const wasRight = picked !== null && isRight(face, picked);
  useEffect(() => {
    if (!timed || picked === null) return;
    const id = setTimeout(goOn, wasRight ? SHOW_RIGHT_MS : SHOW_WRONG_MS);
    return () => clearTimeout(id);
    // One wait per answer; `goOn` is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timed, picked, face.id]);

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-text">{t('who')}</h2>
        {timed ? (
          <span className="tabular-nums text-text-muted">{t('seconds', { count: left })}</span>
        ) : null}
      </div>
      <FacePhoto
        key={face.id}
        face={face}
        alt={t('faceAlt')}
        className="mx-auto aspect-square w-full max-w-72"
      />
      <ul className="grid gap-2 sm:grid-cols-2">
        {round.names.map((name, i) => {
          const right = picked !== null && isRight(face, name);
          const wrong = picked === name && !right;
          return (
            <li key={i}>
              <button
                type="button"
                aria-disabled={picked !== null || undefined}
                onClick={() => pick(name)}
                className={cx(
                  'flex min-h-14 w-full items-center gap-2 rounded-control px-4 py-2 text-start font-semibold text-text ring-inset transition-colors',
                  right
                    ? 'bg-[color-mix(in_srgb,var(--color-success)_16%,var(--color-surface-raised))] ring-2 ring-success'
                    : wrong
                      ? 'bg-surface-sunken ring-2 ring-border-strong'
                      : 'bg-surface-raised ring-1 ring-border',
                )}
              >
                <span className="min-w-0 flex-1 break-words">
                  <bdi>{name}</bdi>
                </span>
                {right ? <Check aria-hidden className="size-5 shrink-0 text-success" /> : null}
                {wrong ? <X aria-hidden className="size-5 shrink-0 text-text-muted" /> : null}
              </button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="min-h-6 text-center font-semibold text-text">
        {picked === null ? '' : wasRight ? t('right') : t('wrong', { name: face.name })}
      </p>
      <div className="flex justify-center gap-2">
        {!timed && picked !== null ? <Button onClick={goOn}>{t('next')}</Button> : null}
        <Button variant="ghost" onClick={onOver}>
          {t('stop')}
        </Button>
      </div>
      {round.upNext && round.upNext.id !== face.id ? (
        <span aria-hidden className="sr-only">
          <FacePhoto key={round.upNext.id} face={round.upNext} alt="" className="size-1" />
        </span>
      ) : null}
    </div>
  );
}
