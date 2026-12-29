'use client';

import { Search, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { PlaceStoryOption } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field, TextArea, TextInput } from '@/components/ui/Field';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { storiesKey, usePlaceStoryOptions, type PlaceStoryItem } from '@/lib/parse/sharedMoments';
import type { TimelineActivity } from '@/lib/parse/timeline';

/**
 * Picking the story of a step's place (docs/plans/shared-moments.md, section
 * 2). The app only suggests: the nearest article to a restaurant is often the
 * church next door. Organizers can also search, or write their own words only.
 */
export function StoryPicker({
  tripId,
  activity,
  story,
  onClose,
}: {
  tripId: string;
  activity: TimelineActivity;
  story: PlaceStoryItem | undefined;
  onClose: () => void;
}) {
  const t = useTranslations('placeStory');
  const tr = useTranslations();
  const locale = useLocale();
  const invalidate = [storiesKey(tripId)];
  const save = useCloud('savePlaceStory', invalidate);
  const remove = useCloud('deletePlaceStory', invalidate);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(story?.wikidataId ?? null);
  const [note, setNote] = useState(story?.note ?? '');
  const found = usePlaceStoryOptions(activity.id, locale, query);
  const enabled = found.data?.enabled !== false;
  const busy = save.isPending || remove.isPending;
  const error = save.error ?? remove.error;

  // What is picked now stays in the list, also when a search does not find it.
  const [chosen, setChosen] = useState<PlaceStoryOption | null>(
    story?.wikidataId
      ? {
          wikidataId: story.wikidataId,
          title: story.article?.title ?? '',
          description: null,
          distance: null,
        }
      : null,
  );
  const options = found.data?.options ?? [];
  const shown =
    chosen && !options.some((o) => o.wikidataId === chosen.wikidataId)
      ? [chosen, ...options]
      : options;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={t('pickTitle')}
      description={enabled ? t('pickBody') : t('ownBody')}
      closeLabel={tr('common.close')}
      footer={
        <>
          {story ? (
            <Button
              variant="ghost"
              className="me-auto text-danger"
              disabled={busy}
              onClick={() => remove.mutate({ activityId: activity.id }, { onSuccess: onClose })}
            >
              <Trash2 aria-hidden className="size-4" />
              {t('remove')}
            </Button>
          ) : null}
          <Button
            disabled={busy || (!picked && !note.trim())}
            onClick={() =>
              save.mutate(
                {
                  activityId: activity.id,
                  wikidataId: picked,
                  ...(note.trim() ? { note: note.trim() } : {}),
                },
                { onSuccess: onClose },
              )
            }
          >
            {save.isPending ? t('fetching') : t('save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {enabled ? (
          <>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(typed.trim().length >= 2 ? typed.trim() : '');
              }}
            >
              <TextInput
                aria-label={t('searchLabel')}
                placeholder={t('searchPlaceholder')}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                maxLength={80}
                dir="auto"
                className="flex-1"
              />
              <Button type="submit" variant="secondary" disabled={found.isFetching}>
                <Search aria-hidden className="size-4" />
                {t('search')}
              </Button>
            </form>
            {found.isPending ? (
              <Skeleton className="h-40 rounded-card" />
            ) : (
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 px-1 text-sm font-bold text-text">
                  {query ? t('foundFor', { query }) : t('nearby')}
                </legend>
                {found.error ? (
                  <Notice tone="danger">{tr(errorKey(found.error) as 'errors.GENERIC')}</Notice>
                ) : options.length ? null : (
                  <p className="px-1 text-sm text-text-muted">
                    {query ? t('nothingFound') : t('nothingNearby')}
                  </p>
                )}
                {shown.map((o) => (
                  <Option
                    key={o.wikidataId}
                    checked={picked === o.wikidataId}
                    onChange={() => {
                      setPicked(o.wikidataId);
                      setChosen(o);
                    }}
                    title={o.title}
                    detail={o.description}
                    distance={o.distance === null ? null : t('away', { meters: o.distance })}
                  />
                ))}
                <Option
                  checked={picked === null}
                  onChange={() => {
                    setPicked(null);
                    setChosen(null);
                  }}
                  title={t('none')}
                  detail={t('noneHint')}
                  distance={null}
                />
              </fieldset>
            )}
          </>
        ) : null}
        <Field label={t('noteLabel')} hint={t('noteHint')}>
          <TextArea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={600}
            rows={3}
            dir="auto"
          />
        </Field>
        {enabled ? <p className="text-xs text-text-muted">{t('privacy')}</p> : null}
        {error ? <Notice tone="danger">{tr(errorKey(error) as 'errors.GENERIC')}</Notice> : null}
      </div>
    </Dialog>
  );
}

function Option({
  checked,
  onChange,
  title,
  detail,
  distance,
}: {
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string | null;
  distance: string | null;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-card px-3 py-2 hover:bg-surface-sunken has-checked:bg-primary-soft">
      <input
        type="radio"
        name="place-story"
        checked={checked}
        onChange={onChange}
        className="mt-1 size-4 shrink-0 accent-primary"
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold text-text">
          <bdi>{title}</bdi>
        </span>
        {detail || distance ? (
          <span className="text-sm text-text-muted">
            {detail ? <bdi>{detail}</bdi> : null}
            {detail && distance ? ' · ' : null}
            {distance}
          </span>
        ) : null}
      </span>
    </label>
  );
}
