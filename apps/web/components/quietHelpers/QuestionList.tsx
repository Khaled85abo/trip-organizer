import { ChevronDown } from 'lucide-react';
import type { TripQuestionItem } from '@/lib/parse/quietHelpers';

/** Questions that open on their answer. */
export function QuestionList({ questions }: { questions: TripQuestionItem[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border/70">
      {questions.map((q) => (
        <li key={q.id}>
          <details className="group">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-control px-3 py-2 font-semibold text-text [&::-webkit-details-marker]:hidden">
              <span dir="auto" className="flex-1">
                {q.question}
              </span>
              <ChevronDown
                aria-hidden
                className="size-5 shrink-0 text-text-muted transition-transform group-open:rotate-180"
              />
            </summary>
            <p dir="auto" className="whitespace-pre-line px-3 pb-3 leading-relaxed text-text">
              {q.answer}
            </p>
          </details>
        </li>
      ))}
    </ul>
  );
}
