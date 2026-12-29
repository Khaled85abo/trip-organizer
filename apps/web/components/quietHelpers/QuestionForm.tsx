'use client';

import { Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, Select, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { questionsKey } from '@/lib/parse/quietHelpers';
import { useTimeline } from '@/lib/parse/timeline';

export interface QuestionStart {
  /** The question being edited; a new one without it. */
  id?: string;
  question: string;
  answer: string;
  activityId?: string | null;
}

/**
 * Writing a question and its answer for everyone (docs/plans/quiet-helpers.md,
 * section 3). Opened from a reply on a private line it starts from what was
 * said there: nothing is saved until the organizer has read and edited it.
 */
export function QuestionForm({
  tripId,
  start,
  hint,
  onClose,
}: {
  tripId: string;
  start: QuestionStart;
  hint?: string;
  onClose: () => void;
}) {
  const t = useTranslations('questions');
  const tr = useTranslations();
  const locale = useLocale();
  const { data: timeline } = useTimeline(tripId);
  const invalidate = [questionsKey(tripId)];
  const save = useCloud('saveTripQuestion', invalidate);
  const remove = useCloud('deleteTripQuestion', invalidate);
  const [question, setQuestion] = useState(start.question);
  const [answer, setAnswer] = useState(start.answer);
  const [activityId, setActivityId] = useState(start.activityId ?? '');
  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;
  const ready = question.trim().length >= 3 && answer.trim().length > 0;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={start.id ? t('editTitle') : t('addTitle')}
      description={hint}
      closeLabel={tr('common.close')}
      footer={
        <>
          {start.id ? (
            <Button
              variant="ghost"
              className="me-auto text-danger"
              disabled={busy}
              onClick={() => remove.mutate({ questionId: start.id }, { onSuccess: onClose })}
            >
              <Trash2 aria-hidden className="size-4" />
              {t('remove')}
            </Button>
          ) : null}
          <Button
            disabled={busy || !ready}
            onClick={() =>
              save.mutate(
                {
                  tripId,
                  ...(start.id ? { questionId: start.id } : {}),
                  question: question.trim(),
                  answer: answer.trim(),
                  activityId: activityId || null,
                },
                { onSuccess: onClose },
              )
            }
          >
            {t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label={t('questionLabel')}>
          <TextArea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={200}
            rows={2}
            dir="auto"
          />
        </Field>
        <Field label={t('answerLabel')}>
          <TextArea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={1000}
            rows={4}
            dir="auto"
          />
        </Field>
        <Field label={t('stepLabel')}>
          <Select value={activityId} onChange={(e) => setActivityId(e.target.value)}>
            <option value="">{t('noStep')}</option>
            {timeline?.activities.map((a) => (
              <option key={a.id} value={a.id}>
                {pickText(a.title, locale)}
              </option>
            ))}
          </Select>
        </Field>
        {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      </div>
    </Dialog>
  );
}
