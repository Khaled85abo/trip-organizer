'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { MAX_DAY_LINE, type BookQuestion } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Field, Switch, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { useSendOrQueue } from '@/lib/offline/outbox';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { bookKey, dayLinesKey } from '@/lib/parse/prepared';
import { useLocal, writeLocal } from '@/lib/storage/local';

/** Whether this member signs their lines: remembered on the phone, unsigned until they say so. */
export const signKey = 'to_book:sign';

/**
 * A line for the trip book (docs/plans/well-prepared.md, section 7): the day's
 * question, an answer, and whether the writer's first name may stand under it.
 * Small until something is written. Without signal it waits on the phone.
 */
export function LineForm({
  tripId,
  day,
  question,
  hint,
  line,
  onDone,
  onCancel,
  cancelLabel,
}: {
  tripId: string;
  day: string;
  question: BookQuestion;
  hint?: string;
  /** What they wrote before. */
  line?: { id: string; text: string; named: boolean };
  onDone: (outcome: 'sent' | 'queued' | 'gone') => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const t = useTranslations('book');
  const te = useTranslations();
  const queryClient = useQueryClient();
  const sendOrQueue = useSendOrQueue();
  const signs = useLocal(signKey) === '1';
  const [text, setText] = useState(line?.text ?? '');
  const [picked, setPicked] = useState<boolean | null>(line?.named ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const remove = useCloud<{ lineId: string }>('deleteDayLine', [
    dayLinesKey(tripId),
    bookKey(tripId),
  ]);
  const named = picked ?? signs;
  const clean = text.trim();
  const problem = error ?? remove.error;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const outcome = await sendOrQueue('saveDayLine', { tripId, day, text: clean, named }, tripId);
      writeLocal(signKey, named ? '1' : '0');
      if (outcome === 'sent')
        await Promise.all(
          [dayLinesKey(tripId), bookKey(tripId)].map((queryKey) =>
            queryClient.invalidateQueries({ queryKey }),
          ),
        );
      onDone(outcome);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (clean) void save();
      }}
    >
      <Field
        label={<span className="text-base font-extrabold">{t(`questions.${question}`)}</span>}
        hint={hint}
      >
        <TextArea
          rows={2}
          value={text}
          maxLength={MAX_DAY_LINE}
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      {clean ? (
        <Switch
          label={t('sign')}
          description={t('signHint')}
          checked={named}
          onChange={setPicked}
        />
      ) : null}
      {problem ? <Notice tone="danger">{te(errorKey(problem) as 'errors.GENERIC')}</Notice> : null}
      <div className="flex flex-wrap gap-2">
        {clean ? (
          <Button type="submit" disabled={busy}>
            {te('common.save')}
          </Button>
        ) : null}
        {line ? (
          <Button
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ lineId: line.id }, { onSuccess: () => onDone('gone') })}
          >
            {t('takeBack')}
          </Button>
        ) : null}
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel ?? te('common.cancel')}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
