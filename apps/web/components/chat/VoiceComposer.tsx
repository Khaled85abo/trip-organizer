'use client';

import { SendHorizontal, Square, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef } from 'react';
import { CHAT_MESSAGE_MAX, VOICE_MAX_SECONDS } from '@trip-organizer/shared';
import { IconButton } from '@/components/ui/IconButton';
import type { Recorder } from '@/lib/voice/useRecorder';
import { useClock, VoicePlayer } from './VoicePlayer';

/** The last stretch says how much is left. */
const WARN_SECONDS = 15;
const LIVE_BARS = 36;

/**
 * In place of the text field while a voice message is made: recording it,
 * then listening to it before it is sent or thrown away. The words beside it
 * are for those who cannot listen: asked for, not required (D9).
 */
export function VoiceComposer({
  recorder,
  words,
  onWords,
  onSend,
}: {
  recorder: Recorder;
  words: string;
  onWords: (words: string) => void;
  onSend: () => void;
}) {
  const t = useTranslations('chat.voice');
  const clock = useClock();
  const wordsId = useId();
  const stopRef = useRef<HTMLButtonElement>(null);
  const { state } = recorder;
  const step = state.step;
  // The text field, and the focus in it, went away: the next thing to press takes it.
  useEffect(() => {
    if (step === 'recording') stopRef.current?.focus();
  }, [step]);

  if (state.step === 'idle') return null;
  if (state.step === 'ready') {
    const { recording } = state;
    return (
      <div className="flex flex-col gap-1.5 p-1">
        <VoicePlayer
          src={recording.url}
          seconds={recording.seconds}
          peaks={recording.peaks}
          className="rounded-control bg-surface-sunken/70 px-2.5 py-1.5"
        />
        <label htmlFor={wordsId} className="px-2 pt-0.5 text-xs font-bold text-text-muted">
          {t('wordsLabel')}
        </label>
        <div className="flex items-end gap-1">
          <IconButton
            label={t('discard')}
            icon={<Trash2 className="size-5" />}
            onClick={() => {
              onWords('');
              recorder.discard();
            }}
            className="text-text-muted"
          />
          <textarea
            id={wordsId}
            dir="auto"
            rows={1}
            maxLength={CHAT_MESSAGE_MAX}
            value={words}
            placeholder={t('wordsPlaceholder')}
            onChange={(e) => {
              onWords(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
            }}
            className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-control bg-surface-sunken/70 px-3 py-2.5 text-base leading-snug text-text outline-none placeholder:text-text-muted focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button
            type="button"
            onClick={onSend}
            aria-label={t('send')}
            title={t('send')}
            className="grid size-11 shrink-0 place-items-center rounded-pill bg-cta text-on-cta shadow-card transition-transform active:scale-95"
          >
            <SendHorizontal aria-hidden className="size-5 rtl:-scale-x-100" />
          </button>
        </div>
      </div>
    );
  }

  const seconds = state.step === 'recording' ? state.seconds : 0;
  const levels = state.step === 'recording' ? state.levels.slice(-LIVE_BARS) : [];
  const left = Math.ceil(VOICE_MAX_SECONDS - seconds);
  return (
    <div className="flex items-center gap-2 p-0.5">
      <IconButton
        label={t('discard')}
        icon={<Trash2 className="size-5" />}
        onClick={recorder.discard}
        className="text-text-muted"
      />
      {state.step === 'asking' ? (
        <p role="status" className="min-w-0 flex-1 text-sm font-semibold text-text-muted">
          {t('asking')}
        </p>
      ) : (
        <>
          <p role="status" className="sr-only">
            {t('recording')}
          </p>
          <span aria-hidden className="size-2.5 shrink-0 animate-pulse rounded-pill bg-danger" />
          <span className="shrink-0 text-sm font-extrabold tabular-nums">{clock(seconds)}</span>
          <span aria-hidden className="flex h-8 min-w-0 flex-1 items-center justify-end gap-[2px]">
            {levels.map((level, i) => (
              <span
                key={i}
                style={{ height: `${Math.max(8, Math.min(100, Math.sqrt(level) * 160))}%` }}
                className="w-1 shrink rounded-pill bg-primary"
              />
            ))}
          </span>
          {left <= WARN_SECONDS ? (
            <>
              {/* Said once, not every second. */}
              <span role="status" className="sr-only">
                {t('left', { count: WARN_SECONDS })}
              </span>
              <span aria-hidden className="shrink-0 text-xs font-bold text-text-muted">
                {t('left', { count: left })}
              </span>
            </>
          ) : null}
        </>
      )}
      <button
        ref={stopRef}
        type="button"
        onClick={recorder.stop}
        disabled={state.step === 'asking'}
        aria-label={t('stop')}
        title={t('stop')}
        className="grid size-11 shrink-0 place-items-center rounded-pill bg-cta text-on-cta shadow-card transition-transform active:scale-95 disabled:opacity-45"
      >
        <Square aria-hidden className="size-4 fill-current" />
      </button>
    </div>
  );
}
