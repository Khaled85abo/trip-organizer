import { talkTopics, type CardFacts, type Topic } from '@trip-organizer/shared';
import type { MemberCard } from '@/lib/parse/media';
import type { Timeline } from '@/lib/parse/timeline';
import { endOf, type Point } from '@/lib/trip/points';

/**
 * When and with whom there is something to talk about
 * (docs/plans/in-good-company.md, section 2). Pure.
 */
const BEFORE_MS = 30 * 60_000;

/**
 * Around a meal, a journey or one's own pod in free time, with the others
 * there. Not on a step people choose to join: who did is not shown to members.
 */
export function isTalkTime({ activity, joined, pod }: Point, now: Date): boolean {
  const t = now.getTime();
  if (!joined || activity.status === 'cancelled' || activity.participation === 'opt_in')
    return false;
  if (t < Date.parse(activity.startAt) - BEFORE_MS || t >= endOf(activity)) return false;
  if (activity.type === 'free_time') return pod !== null;
  return !activity.allDay && (activity.type === 'meal' || activity.type === 'transport');
}

export const factsOf = (card: MemberCard): CardFacts => ({
  id: card.id,
  interests: card.interests ?? [],
  funFacts: card.funFacts,
});

/** The step's topics for this member; the same order on their phone until it is over. */
export function topicsFor(
  { activity, pod }: Point,
  timeline: Timeline,
  cards: readonly MemberCard[],
): Topic[] {
  const mine = timeline.me.memberId;
  const me = cards.find((c) => c.id === mine);
  const there = new Set(
    pod
      ? pod.members.filter((m) => m.status === 'in').map((m) => m.memberId)
      : timeline.roster.filter((m) => m.rsvp !== 'no').map((m) => m.id),
  );
  if (!me || !there.has(mine)) return [];
  return talkTopics(
    factsOf(me),
    cards.filter((c) => there.has(c.id)).map(factsOf),
    activity.id + mine,
  );
}
