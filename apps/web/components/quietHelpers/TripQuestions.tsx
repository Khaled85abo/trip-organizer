'use client';

import { MessageCircle, Pencil, Plus, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { pickText } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { PageHero } from '@/components/ui/PageHero';
import { Skeleton } from '@/components/ui/Skeleton';
import { Link } from '@/i18n/navigation';
import { useTripQuestions, type TripQuestionItem } from '@/lib/parse/quietHelpers';
import { useTimeline } from '@/lib/parse/timeline';
import { searchQuestions } from '@/lib/questions/match';
import { QuestionForm, type QuestionStart } from './QuestionForm';

/**
 * The trip's questions (docs/plans/quiet-helpers.md, section 3): what the
 * organizers answered once for everyone, with a search; kept offline.
 */
export function TripQuestions({ tripId }: { tripId: string }) {
  const t = useTranslations('questions');
  const locale = useLocale();
  const { data: timeline } = useTimeline(tripId);
  const { data: questions, isPending } = useTripQuestions(tripId);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<QuestionStart | null>(null);
  if (isPending || !timeline) return <Skeleton className="h-96 rounded-card" />;
  if (!questions) return <EmptyState title={t('loadError')} />;

  const organizer = timeline.me.isOrganizer && timeline.trip.status !== 'archived';
  const titleOf = new Map(timeline.activities.map((a) => [a.id, pickText(a.title, locale)]));
  const found = searchQuestions(search, questions);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <PageHero
        art="chat"
        title={t('title')}
        tagline={t('tagline')}
        actions={
          organizer ? (
            <Button onClick={() => setForm({ question: '', answer: '' })}>
              <Plus aria-hidden className="size-4" />
              {t('add')}
            </Button>
          ) : undefined
        }
      />
      {questions.length ? (
        <label className="flex min-h-12 items-center gap-2 rounded-pill bg-surface-raised px-4 ring-1 ring-inset ring-border focus-within:outline-2 focus-within:outline-focus">
          <Search aria-hidden className="size-5 shrink-0 text-text-muted" />
          <span className="sr-only">{t('search')}</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            dir="auto"
            className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none"
          />
        </label>
      ) : null}
      {found.length ? (
        <ul className="flex flex-col gap-3">
          {found.map((q) => (
            <li key={q.id} className="card flex items-start gap-3 p-4 sm:p-5">
              <QuestionText
                item={q}
                stepTitle={q.activityId ? titleOf.get(q.activityId) : undefined}
              />
              {organizer ? (
                <IconButton
                  label={t('edit', { question: q.question })}
                  icon={<Pencil aria-hidden className="size-4" />}
                  onClick={() => setForm(q)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={questions.length ? t('nothingFound') : t('empty')}
          body={questions.length ? undefined : organizer ? t('emptyOrganizer') : t('emptyMember')}
        />
      )}
      {timeline.me.isOrganizer ? null : (
        <Button asChild variant="secondary" className="w-fit">
          <Link href={`/trips/${tripId}/chat/organizers`}>
            <MessageCircle aria-hidden className="size-4" />
            {t('askOrganizers')}
          </Link>
        </Button>
      )}
      {form ? <QuestionForm tripId={tripId} start={form} onClose={() => setForm(null)} /> : null}
    </div>
  );
}

function QuestionText({ item, stepTitle }: { item: TripQuestionItem; stepTitle?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <h3 dir="auto" className="font-bold text-text">
        {item.question}
      </h3>
      <p dir="auto" className="mt-1 whitespace-pre-line leading-relaxed text-text">
        {item.answer}
      </p>
      {stepTitle ? <p className="mt-1.5 text-sm text-text-muted">{stepTitle}</p> : null}
    </div>
  );
}
