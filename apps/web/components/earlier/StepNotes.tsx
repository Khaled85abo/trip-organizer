'use client';

import { NotebookPen, Pencil } from 'lucide-react';
import { useFormatter, useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  MAX_STEP_NOTE,
  notesForPlace,
  pickText,
  placeOfStep,
  type StepNote,
} from '@trip-organizer/shared';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/Button';
import { Field, TextArea } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { stepNotesKey, useStepNotes } from '@/lib/parse/earlier';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';

/**
 * *For next time* on a step that has begun, for organizers: what to remember
 * about the place (docs/plans/close-at-hand.md, section 6).
 */
export function NextTimeCard({
  timeline,
  activity,
}: {
  timeline: Timeline;
  activity: TimelineActivity;
}) {
  const t = useTranslations('earlier');
  const tr = useTranslations();
  const now = useNow({ updateInterval: 60_000 });
  const tripId = timeline.trip.id;
  const begun = timeline.me.isOrganizer && Date.parse(activity.startAt) <= +now;
  const { data } = useStepNotes(tripId, begun);
  const [text, setText] = useState<string | null>(null);
  const save = useCloud<{ activityId: string; text: string }>('saveStepNote', [
    stepNotesKey(tripId),
  ]);
  if (!begun || !data) return null;
  const note = data.find((n) => n.activityId === activity.id)?.text;

  if (text === null && !note)
    return (
      <Button variant="ghost" className="w-fit" onClick={() => setText('')}>
        <NotebookPen aria-hidden className="size-4 text-text-muted" />
        {t('noteAdd')}
      </Button>
    );
  return (
    <section aria-labelledby="next-time" className="card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <AppIcon name="old-trips" size="lg" />
        <div className="min-w-0 flex-1">
          <h3 id="next-time" className="text-xl font-extrabold text-text">
            {t('noteTitle')}
          </h3>
          <p className="text-sm text-text-muted">{t('noteWho')}</p>
        </div>
      </div>
      {text === null ? (
        <>
          <p dir="auto" className="whitespace-pre-line leading-relaxed">
            {note}
          </p>
          <Button variant="secondary" className="w-fit" onClick={() => setText(note ?? '')}>
            <Pencil aria-hidden className="size-4" />
            {tr('common.edit')}
          </Button>
        </>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ activityId: activity.id, text }, { onSuccess: () => setText(null) });
          }}
        >
          <Field label={t('noteLabel')} hint={t('noteHint')}>
            <TextArea
              autoFocus
              dir="auto"
              rows={3}
              maxLength={MAX_STEP_NOTE}
              placeholder={t('notePlaceholder')}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          {save.error ? (
            <Notice tone="warning">{tr(errorKey(save.error) as 'errors.GENERIC')}</Notice>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending}>
              {tr(save.isPending ? 'common.saving' : 'common.save')}
            </Button>
            <Button variant="ghost" onClick={() => setText(null)}>
              {tr('common.cancel')}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

/** What was written down about the place of the step being planned, in its editor. */
export function EarlierNotes({
  tripId,
  step,
  activityId,
}: {
  tripId: string;
  step: Parameters<typeof placeOfStep>[0];
  activityId?: string;
}) {
  const t = useTranslations('earlier');
  const locale = useLocale();
  const format = useFormatter();
  const { data } = useStepNotes(tripId);
  const notes = notesForPlace(data ?? [], placeOfStep(step), activityId).slice(0, 3);
  if (!notes.length) return null;
  return (
    <section
      aria-labelledby="earlier-notes"
      className="flex items-start gap-3 rounded-card bg-primary-soft/50 p-4 ring-1 ring-inset ring-border/70"
    >
      <AppIcon name="old-trips" size="md" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <h3 id="earlier-notes" className="font-semibold">
          {t('notesTitle')}
        </h3>
        <ul className="flex flex-col gap-3">
          {notes.map((note) => (
            <li key={note.activityId} className="flex flex-col">
              <p dir="auto" className="whitespace-pre-line leading-relaxed">
                {note.text}
              </p>
              <p className="text-sm text-text-muted">
                {[
                  pickText(note.title, locale),
                  note.trip ? pickText(note.trip, locale) : t('thisTrip'),
                  format.dateTime(new Date(note.at), { dateStyle: 'medium' }),
                ].join(' · ')}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** For the plan's rows: the latest note about a step's place, while the step is still ahead. */
export function useNoteFor(tripId: string) {
  const { data } = useStepNotes(tripId);
  const now = useNow({ updateInterval: 60_000 });
  return useMemo(
    () =>
      (activity: TimelineActivity): StepNote | null =>
        data?.length && activity.status !== 'cancelled' && Date.parse(activity.startAt) > +now
          ? (notesForPlace(data, placeOfStep(activity), activity.id, activity.startAt)[0] ?? null)
          : null,
    [data, now],
  );
}
