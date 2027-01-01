import { describe, expect, it, vi } from 'vitest';
import type { MemberCard } from '@/lib/parse/media';
import type { Timeline } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { isTalkTime, topicsFor } from './talk';

vi.mock('@/i18n/navigation', () => ({}));

const point = (over: Record<string, unknown> = {}, rest: Partial<Point> = {}) =>
  ({
    joined: true,
    pod: null,
    activity: {
      id: 'dinner',
      type: 'meal',
      status: 'published',
      participation: 'required',
      startAt: '2026-12-29T18:00:00.000Z',
      endAt: '2026-12-29T20:00:00.000Z',
      ...over,
    },
    ...rest,
  }) as unknown as Point;
const at = (time: string) => new Date(`2026-12-29T${time}:00.000Z`);
const inPod = (...ids: string[]) =>
  ({ members: ids.map((memberId) => ({ memberId, status: 'in' })) }) as unknown as Point['pod'];

describe('when there is something to talk about', () => {
  it('is from half an hour before a meal until it ends', () => {
    expect(isTalkTime(point(), at('17:29'))).toBe(false);
    expect(isTalkTime(point(), at('17:30'))).toBe(true);
    expect(isTalkTime(point(), at('19:59'))).toBe(true);
    expect(isTalkTime(point(), at('20:00'))).toBe(false);
  });
  it('is not on other steps, a cancelled one or one the member is not on', () => {
    expect(isTalkTime(point({ type: 'transport' }), at('18:30'))).toBe(true);
    expect(isTalkTime(point({ type: 'activity' }), at('18:30'))).toBe(false);
    expect(isTalkTime(point({ status: 'cancelled' }), at('18:30'))).toBe(false);
    expect(isTalkTime(point({ participation: 'opt_in' }), at('18:30'))).toBe(false);
    expect(isTalkTime(point({}, { joined: false }), at('18:30'))).toBe(false);
  });
  it('is in free time only for who has a pod', () => {
    expect(isTalkTime(point({ type: 'free_time' }), at('18:30'))).toBe(false);
    expect(isTalkTime(point({ type: 'free_time' }, { pod: inPod('me') }), at('18:30'))).toBe(true);
  });
});

describe('with whom', () => {
  const card = (id: string, over: Partial<MemberCard> = {}) =>
    ({ id, displayName: id, funFacts: {}, interests: ['climbing'], ...over }) as MemberCard;
  const cards = [card('me'), card('lukas'), card('mei'), card('ola')];
  const timeline = {
    me: { memberId: 'me' },
    roster: [
      { id: 'me', rsvp: 'yes' },
      { id: 'lukas', rsvp: 'pending' },
      { id: 'mei', rsvp: 'no' },
    ],
  } as unknown as Timeline;
  const who = (p: Point) => topicsFor(p, timeline, cards).map((topic) => topic.memberId);

  it('is with those who come', () => {
    expect(who(point())).toEqual(['lukas']);
  });
  it('is with one’s own pod, not from its waiting list', () => {
    expect(who(point({}, { pod: inPod('me', 'ola') }))).toEqual(['ola']);
    expect(who(point({}, { pod: inPod('ola') }))).toEqual([]);
  });
  it('is nobody for someone without a card of their own, as in a preview', () => {
    expect(topicsFor(point(), timeline, cards.slice(1))).toEqual([]);
  });
});
