'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { moods, type Mood } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { cx } from '@/lib/cx';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { moodKey, useMood } from '@/lib/parse/quietHelpers';
import { MoodFace } from './MoodFace';

/**
 * *How are you holding up?* on My Trip (docs/plans/quiet-helpers.md, section 2):
 * three faces and *I'd like to talk*, while an organizer's question is open.
 * Gone once answered. The organizer who asked is not asked.
 */
export function MoodCard({ tripId, memberId }: { tripId: string; memberId: string }) {
  const t = useTranslations('mood');
  const te = useTranslations();
  const { data } = useMood(tripId);
  const answer = useCloud<{ askId: string; mood: Mood; talk: boolean }>('answerMood', [
    moodKey(tripId),
  ]);
  const [mood, setMood] = useState<Mood | null>(null);
  const [talk, setTalk] = useState(false);
  const ask = data?.ask;
  if (!ask || ask.askedBy === memberId) return null;
  if (answer.isSuccess)
    return <Notice tone="success">{answer.variables.talk ? t('thanksTalk') : t('thanks')}</Notice>;
  if (data.answered) return null;

  return (
    <section
      aria-labelledby="mood-question"
      className="card bg-surface-raised/92 flex flex-col gap-3 p-4 sm:p-5"
    >
      <div>
        <h2 id="mood-question" className="text-xl font-extrabold text-text">
          {t('question')}
        </h2>
        <p className="text-sm text-text-muted">{t('hint')}</p>
      </div>
      <div role="radiogroup" aria-labelledby="mood-question" className="grid grid-cols-3 gap-2">
        {moods.map((m) => (
          <label
            key={m}
            className={cx(
              'flex cursor-pointer flex-col items-center gap-1.5 rounded-control px-2 py-3 text-sm font-semibold text-text transition-colors',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
              mood === m
                ? 'bg-primary-soft ring-2 ring-inset ring-primary'
                : 'bg-surface-sunken/70',
            )}
          >
            <input
              type="radio"
              name="mood"
              value={m}
              checked={mood === m}
              onChange={() => setMood(m)}
              className="sr-only"
            />
            <MoodFace mood={m} className="size-12" />
            {t(m)}
          </label>
        ))}
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={talk}
          onChange={(e) => setTalk(e.target.checked)}
          className="size-5 accent-primary"
        />
        <span>
          <span className="font-semibold text-text">{t('talk')}</span>
          <span className="block text-sm text-text-muted">{t('talkHint')}</span>
        </span>
      </label>
      {answer.isError ? (
        <Notice tone="danger">{te(errorKey(answer.error) as 'errors.GENERIC')}</Notice>
      ) : null}
      <Button
        className="w-fit"
        disabled={!mood || answer.isPending}
        onClick={() => mood && answer.mutate({ askId: ask.id, mood, talk })}
      >
        {t('send')}
      </Button>
    </section>
  );
}
