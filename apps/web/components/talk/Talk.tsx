'use client';

import { MessagesSquare, RefreshCw } from 'lucide-react';
import { useLocale, useNow, useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';
import { inCommon, type InCommon, type Topic } from '@trip-organizer/shared';
import { Button } from '@/components/ui/Button';
import { RowArt } from '@/components/ui/RowCard';
import { Link } from '@/i18n/navigation';
import { factsOf, isTalkTime, topicsFor } from '@/lib/day/talk';
import { useDirectory, type MemberCard } from '@/lib/parse/media';
import type { Timeline } from '@/lib/parse/timeline';
import { commaList, isolate } from '@/lib/text/bidi';
import type { Point } from '@/lib/trip/points';

/** What two cards share, in words: the interests, then the answers they have alike. */
export function useCommonText() {
  const t = useTranslations('talk');
  const locale = useLocale();
  return ({ interests, answers }: InCommon) =>
    commaList(
      [
        ...interests.map((i) => t(`interests.${i}`)),
        ...answers.map((a) => isolate(a.answer.trim())),
      ],
      locale,
    );
}

/** One topic as a sentence, always about the reader and one other. */
function useTopicText(cards: readonly MemberCard[]) {
  const t = useTranslations('talk');
  const common = useCommonText();
  return (topic: Topic) => {
    const name = isolate(cards.find((c) => c.id === topic.memberId)?.displayName ?? '');
    if (topic.kind === 'ask') return t('ask', { name, about: isolate(topic.about) });
    if (topic.kind === 'answer')
      return t(`alike.${topic.prompt}`, { name, answer: isolate(topic.answer.trim()) });
    return t('both', { name, things: common({ interests: topic.interests, answers: [] }) });
  };
}

function useTopics(point: Point, timeline: Timeline) {
  const { data: cards } = useDirectory(timeline.trip.id);
  const topics = useMemo(
    () => (cards ? topicsFor(point, timeline, cards) : []),
    [cards, point, timeline],
  );
  return { cards: cards ?? [], topics };
}

/**
 * *Something to talk about* (docs/plans/in-good-company.md, section 2), on a
 * meal, a journey or one's pod while it lasts. Nothing about it is sent.
 */
export function TalkCard({ point, timeline }: { point: Point; timeline: Timeline }) {
  const now = useNow({ updateInterval: 60_000 });
  return isTalkTime(point, now) ? <Topics point={point} timeline={timeline} /> : null;
}

function Topics({ point, timeline }: { point: Point; timeline: Timeline }) {
  const t = useTranslations('talk');
  const { cards, topics } = useTopics(point, timeline);
  const say = useTopicText(cards);
  const [at, setAt] = useState(0);
  const topic = topics[at % Math.max(topics.length, 1)];
  const mine = cards.find((c) => c.id === timeline.me.memberId);
  if (!topic) return null;
  return (
    <section id="talk" aria-labelledby="talk-title" className="card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <RowArt art="chat" />
        <div className="min-w-0 flex-1">
          <h3 id="talk-title" className="text-sm font-bold text-text-muted">
            {t('title')}
          </h3>
          <p aria-live="polite" className="text-lg font-bold leading-snug text-text">
            {say(topic)}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {topics.length > 1 ? (
          <Button variant="secondary" onClick={() => setAt((n) => n + 1)}>
            <RefreshCw aria-hidden className="size-4" />
            {t('another')}
          </Button>
        ) : null}
        {mine && !mine.interests?.length ? (
          <Link
            href={`/trips/${timeline.trip.id}/directory`}
            className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline underline-offset-4"
          >
            {t('choose')}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/**
 * The first topic in a line under the facts on the step's card on My Trip,
 * which leave room for it. Mounted only at its time.
 */
export function TalkLine({
  point,
  timeline,
  children,
}: {
  point: Point;
  timeline: Timeline;
  children: (said: boolean) => ReactNode;
}) {
  const { cards, topics } = useTopics(point, timeline);
  const say = useTopicText(cards);
  return (
    <>
      {children(topics.length > 0)}
      {topics[0] ? (
        <p className="flex items-start gap-2 text-[0.8125rem] leading-snug">
          <MessagesSquare aria-hidden className="size-4 shrink-0 text-accent" />
          <span className="line-clamp-3 min-w-0 font-semibold text-text">{say(topics[0])}</span>
        </p>
      ) : null}
    </>
  );
}

/** On somebody's card: what the reader shares with them. */
export function InCommonLine({ me, card }: { me: MemberCard | undefined; card: MemberCard }) {
  const t = useTranslations('talk');
  const text = useCommonText();
  const common = me ? inCommon(factsOf(me), factsOf(card)) : null;
  if (!common || !(common.interests.length || common.answers.length)) return null;
  return (
    <p className="flex items-start gap-2 text-sm font-semibold text-text">
      <MessagesSquare aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
      <span>{t('card', { things: text(common) })}</span>
    </p>
  );
}
