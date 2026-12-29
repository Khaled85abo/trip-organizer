'use client';

import { BookOpenCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeferredValue } from 'react';
import { useTripQuestions } from '@/lib/parse/quietHelpers';
import { matchQuestions } from '@/lib/questions/match';
import { QuestionList } from './QuestionList';

/**
 * Over the composer of a member's line to the organizers: up to two answered
 * questions that match what they are typing (docs/plans/quiet-helpers.md,
 * section 3). Matched on the phone; what is typed goes nowhere.
 */
export function QuestionSuggestions({ tripId, text }: { tripId: string; text: string }) {
  const t = useTranslations('questions');
  const { data } = useTripQuestions(tripId);
  const typed = useDeferredValue(text);
  const found = data ? matchQuestions(typed, data) : [];
  return (
    <div role="status" className="empty:hidden">
      {found.length ? (
        <div className="max-h-52 overflow-y-auto rounded-control bg-primary-soft/60 p-1">
          <p className="flex items-center gap-2 px-3 pt-1.5 text-sm font-bold text-on-primary-soft">
            <BookOpenCheck aria-hidden className="size-4" />
            {t('answeredAlready')}
          </p>
          <QuestionList questions={found} />
        </div>
      ) : null}
    </div>
  );
}
