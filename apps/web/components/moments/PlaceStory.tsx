'use client';

import { BookOpen, ExternalLink, Pencil } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { languages, storyFits } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { SecureImage } from '@/components/ui/SecureImage';
import { yearLabel } from '@/lib/moments/year';
import { errorKey, useCloud } from '@/lib/parse/cloud';
import { storiesKey, usePlaceStories, type PlaceStoryItem } from '@/lib/parse/sharedMoments';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';
import { StoryPicker } from './StoryPicker';

/**
 * What a step's place is (docs/plans/shared-moments.md, section 2): the start
 * of the article an organizer picked, its picture and their own line. Members
 * see nothing where there is no story; organizers a quiet way to add one.
 */
export function PlaceStory({
  timeline,
  activity,
}: {
  timeline: Timeline;
  activity: TimelineActivity;
}) {
  const t = useTranslations('placeStory');
  const locale = useLocale();
  const tripId = timeline.trip.id;
  const { data } = usePlaceStories(tripId, locale);
  const [picking, setPicking] = useState(false);
  const story = data?.find((s) => s.activityId === activity.id);
  const canEdit = timeline.me.isOrganizer && timeline.trip.status !== 'archived';
  const fits = !story || storyFits(story.geo, activity.location?.geo);
  if (!data || (!canEdit && (!story || !fits))) return null;

  return (
    <>
      {story ? (
        <section aria-labelledby="place-story" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h3 id="place-story" className="text-2xl font-extrabold text-text">
              {t('title')}
            </h3>
            {canEdit ? (
              <Button variant="ghost" onClick={() => setPicking(true)}>
                <Pencil aria-hidden className="size-4" />
                {t('change')}
              </Button>
            ) : null}
          </div>
          {fits ? <StoryCard story={story} /> : <Notice>{t('moved')}</Notice>}
          {canEdit && story.incomplete ? <FetchTheRest tripId={tripId} story={story} /> : null}
        </section>
      ) : (
        <Button variant="ghost" className="w-fit" onClick={() => setPicking(true)}>
          <BookOpen aria-hidden className="size-4 text-text-muted" />
          {t('add')}
        </Button>
      )}
      {picking ? (
        <StoryPicker
          tripId={tripId}
          activity={activity}
          story={story}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </>
  );
}

/** Wikipedia was busy when the story was fetched: ask for the same article again. */
function FetchTheRest({ tripId, story }: { tripId: string; story: PlaceStoryItem }) {
  const t = useTranslations('placeStory');
  const tr = useTranslations();
  const save = useCloud('savePlaceStory', [storiesKey(tripId)]);
  return (
    <Notice
      action={
        <Button
          variant="secondary"
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              activityId: story.activityId,
              wikidataId: story.wikidataId,
              refresh: true,
              ...(story.note ? { note: story.note } : {}),
            })
          }
        >
          {save.isPending ? t('fetching') : t('fetchRest')}
        </Button>
      }
    >
      {save.error ? tr(errorKey(save.error) as 'errors.GENERIC') : t('incomplete')}
    </Notice>
  );
}

function StoryCard({ story }: { story: PlaceStoryItem }) {
  const t = useTranslations('placeStory');
  const locale = useLocale();
  const { article, built, credit } = story;
  const other = article && article.language !== locale.split('-')[0] ? article.language : null;
  return (
    <div className="card overflow-hidden">
      {story.hasImage ? (
        <SecureImage
          objectClass="PlaceStory"
          objectId={story.id}
          variant="thumb"
          alt={article ? t('pictureOf', { place: article.title }) : ''}
          className="h-48 w-full sm:h-64"
        />
      ) : null}
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        {article ? (
          <>
            <div className="flex flex-col gap-0.5">
              <h4 className="text-lg font-extrabold leading-tight text-text">
                <bdi lang={article.language}>{article.title}</bdi>
              </h4>
              {built ? (
                <p className="text-sm font-semibold text-text-muted">
                  {t(built.decade ? 'fromDecade' : 'fromYear', {
                    year: yearLabel(built.year, locale),
                  })}
                </p>
              ) : null}
            </div>
            <p
              lang={article.language}
              dir={languages[article.language].dir}
              className="leading-relaxed"
            >
              {article.text}
            </p>
          </>
        ) : null}
        {story.note ? (
          <blockquote
            dir="auto"
            className="rounded-card bg-primary-soft px-4 py-3 leading-relaxed text-text"
          >
            {story.note}
          </blockquote>
        ) : null}
        {article ? (
          <p className="text-xs leading-relaxed text-text-muted">
            {other ? <>{t('inLanguage', { language: languages[other].name })} </> : null}
            <Credit href={article.url}>{t('fromWikipedia')}</Credit>
            {', '}
            <Credit href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Credit>
            {credit ? (
              <>
                {' · '}
                <Credit href={credit.url}>
                  {credit.author ? t('photoBy', { name: credit.author }) : t('photo')}
                </Credit>
                {', '}
                {credit.licenseUrl ? (
                  <Credit href={credit.licenseUrl}>{credit.license}</Credit>
                ) : (
                  <bdi>{credit.license}</bdi>
                )}
              </>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Credit({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-primary underline-offset-2 hover:underline"
    >
      <bdi>{children}</bdi>
      <ExternalLink aria-hidden className="ms-0.5 inline size-3" />
    </a>
  );
}
