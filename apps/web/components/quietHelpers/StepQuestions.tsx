'use client';

import { useTranslations } from 'next-intl';
import { useTripQuestions } from '@/lib/parse/quietHelpers';
import { QuestionList } from './QuestionList';

/** A step's own questions, on its page (docs/plans/quiet-helpers.md, section 3). */
export function StepQuestions({ tripId, activityId }: { tripId: string; activityId: string }) {
  const t = useTranslations('questions');
  const { data } = useTripQuestions(tripId);
  const mine = data?.filter((q) => q.activityId === activityId) ?? [];
  if (!mine.length) return null;
  return (
    <section aria-labelledby="step-questions" className="flex flex-col gap-3">
      <h3 id="step-questions" className="px-1 text-2xl font-extrabold text-text">
        {t('aboutStep', { count: mine.length })}
      </h3>
      <div className="card p-2">
        <QuestionList questions={mine} />
      </div>
    </section>
  );
}
