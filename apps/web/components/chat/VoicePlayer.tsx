'use client';

import { Pause, Play } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { nextSpeed, type VoiceSpeed } from '@trip-organizer/shared';
import { cx } from '@/lib/cx';
import { takeTurn } from '@/lib/voice/turn';

/** "1:05", in the digits of the language. */
export function useClock() {
  const format = useFormatter();
  return (seconds: number) => {
    const whole = Math.max(0, Math.floor(seconds));
    return `${format.number(Math.floor(whole / 60))}:${format.number(whole % 60, {
      minimumIntegerDigits: 2,
    })}`;
  };
}

/** The speed somebody chose stays for the next message, until the app is closed. */
let chosenSpeed: VoiceSpeed = 1;

/**
 * A voice message: play and pause, its shape to move along in, how long it
 * is, and faster (docs/plans/in-good-company.md, section 6). Nothing is
 * loaded before it is played, and only one is heard at a time.
 */
export function VoicePlayer({
  src,
  seconds,
  peaks,
  onPrimary = false,
  className,
}: {
  /** Undefined until its link is known. */
  src: string | undefined;
  seconds: number;
  peaks: readonly number[];
  /** On the blue of one's own messages. */
  onPrimary?: boolean;
  className?: string;
}) {
  const t = useTranslations('chat.voice');
  const format = useFormatter();
  const clock = useClock();
  const audio = useRef<HTMLAudioElement | null>(null);
  const giveTurnBack = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(0);
  const [speed, setSpeed] = useState<VoiceSpeed>(1);

  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current?.removeAttribute('src');
      giveTurnBack.current?.();
    },
    [],
  );

  const play = () => {
    setFailed(false);
    if (!audio.current) {
      if (!src) {
        setFailed(true);
        return;
      }
      const element = new Audio();
      element.preload = 'auto';
      element.src = src;
      element.ontimeupdate = () => setAt(element.currentTime);
      element.onpause = () => {
        setPlaying(false);
        giveTurnBack.current?.();
      };
      element.onplaying = () => setPlaying(true);
      element.onended = () => {
        element.currentTime = 0;
        setAt(0);
      };
      element.onerror = () => {
        // Its link has run out, or there is no connection: the next tap starts afresh.
        audio.current = null;
        setPlaying(false);
        setFailed(true);
        giveTurnBack.current?.();
      };
      // Moved to before it was ever played.
      if (at > 0) element.onloadedmetadata = () => (element.currentTime = at);
      audio.current = element;
    }
    const element = audio.current;
    giveTurnBack.current = takeTurn(() => element.pause());
    setSpeed(chosenSpeed);
    element.playbackRate = chosenSpeed;
    setPlaying(true);
    element.play().catch((err: { name?: string }) => {
      // Paused again before it began is no failure.
      if (err.name === 'AbortError') return;
      setPlaying(false);
      setFailed(true);
    });
  };
  const moveTo = (value: number) => {
    setAt(value);
    if (audio.current) audio.current.currentTime = value;
  };
  const faster = () => {
    chosenSpeed = nextSpeed(speed);
    setSpeed(chosenSpeed);
    if (audio.current) audio.current.playbackRate = chosenSpeed;
  };

  const begun = playing || at > 0;
  const share = seconds > 0 ? Math.min(1, at / seconds) : 0;
  return (
    <div className={cx('flex min-w-0 flex-col', className)}>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => (playing ? audio.current?.pause() : play())}
          aria-label={playing ? t('pause') : t('play', { time: clock(seconds) })}
          title={playing ? t('pause') : undefined}
          className={cx(
            'grid size-10 shrink-0 place-items-center rounded-pill transition-transform active:scale-95',
            onPrimary ? 'bg-on-primary text-primary' : 'bg-primary text-on-primary',
          )}
        >
          {playing ? (
            <Pause aria-hidden className="size-5 fill-current" />
          ) : (
            <Play aria-hidden className="ms-0.5 size-5 fill-current rtl:-scale-x-100" />
          )}
        </button>
        <span
          className={cx(
            'relative flex h-9 min-w-0 flex-1 items-center',
            !onPrimary && 'text-primary',
          )}
        >
          <VoiceShape peaks={peaks} share={begun ? share : 1} />
          <input
            type="range"
            min={0}
            max={Math.max(1, seconds)}
            step={0.1}
            value={Math.min(at, seconds)}
            onChange={(e) => moveTo(Number(e.target.value))}
            aria-label={t('position')}
            aria-valuetext={t('positionOf', { at: clock(at), time: clock(seconds) })}
            className="absolute inset-0 w-full cursor-pointer rounded-control opacity-0 focus-visible:opacity-30"
          />
        </span>
        <span className="shrink-0 text-xs font-bold tabular-nums opacity-85">
          {clock(begun ? at : seconds)}
        </span>
        {begun ? (
          <button
            type="button"
            onClick={faster}
            aria-label={t('speed', { speed: format.number(speed) })}
            title={t('speed', { speed: format.number(speed) })}
            className={cx(
              'min-h-8 min-w-10 shrink-0 rounded-pill px-1.5 text-xs font-extrabold tabular-nums',
              onPrimary ? 'bg-on-primary/20' : 'bg-primary-soft text-on-primary-soft',
            )}
          >
            <span aria-hidden dir="ltr">
              {format.number(speed)}×
            </span>
          </button>
        ) : null}
      </div>
      {failed ? (
        <p role="alert" className="mt-1 text-xs font-semibold">
          {t('cannotPlay')}
        </p>
      ) : null}
    </div>
  );
}

/** The bars of a voice message; those already heard are full, the rest pale. */
export function VoiceShape({ peaks, share }: { peaks: readonly number[]; share: number }) {
  return (
    <span aria-hidden className="flex h-8 w-full min-w-24 items-center gap-[2px]">
      {peaks.map((peak, i) => (
        <span
          key={i}
          style={{ height: `${Math.max(10, peak)}%` }}
          className={cx(
            'min-w-0 flex-1 rounded-pill bg-current transition-opacity',
            (i + 0.5) / peaks.length <= share ? 'opacity-90' : 'opacity-35',
          )}
        />
      ))}
    </span>
  );
}
