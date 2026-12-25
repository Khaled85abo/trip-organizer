import { describe, expect, it } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { findTargets } from './targets';

const geo = { lat: 33.51, lng: 36.3 };
const point = (id: string, over: Partial<TimelineActivity>, phase: Point['phase'] = 'future') =>
  ({
    activity: {
      id,
      type: 'custom',
      title: { default: id },
      status: 'planned',
      location: { name: id, geo },
      ...over,
    } as TimelineActivity,
    phase,
    joined: true,
  }) as Point;

describe('findTargets', () => {
  const points = [
    point('breakfast', { type: 'meal' }, 'past'),
    point('square', { type: 'gathering' }, 'next'),
    point('souq', {}, 'future'),
    point('nowhere', { location: { name: 'No place' } }, 'future'),
  ];
  const now = new Date('2027-06-18T08:00:00Z');

  it('offers the meeting point, the next step and sharing guides', () => {
    const targets = findTargets(
      points,
      [
        {
          id: 's1',
          memberId: 'g1',
          name: 'Maria',
          audience: { guides: true, everyone: true, members: [] },
          location: { lat: 33.5, lng: 36.29, at: '2027-06-18T07:59:00Z' },
          sharingUntil: '2027-06-18T09:00:00Z',
        },
        {
          id: 's2',
          memberId: 'm2',
          name: 'Ben',
          audience: { guides: false, everyone: true, members: [] },
          location: { lat: 33.5, lng: 36.29, at: '2027-06-18T07:59:00Z' },
          sharingUntil: '2027-06-18T09:00:00Z',
        },
      ],
      [
        { id: 'g1', userId: 'u1', displayName: 'Maria', role: 'helper', rsvp: 'yes' },
        { id: 'm2', userId: 'u2', displayName: 'Ben', role: 'member', rsvp: 'yes' },
      ],
      'me',
      now,
    );
    expect(targets.map((t) => t.id)).toEqual(['step:square', 'step:souq', 'guide:g1']);
    expect(targets[0]!.kind).toBe('meeting');
  });

  it('puts the step asked for first, once', () => {
    const targets = findTargets(points, [], [], 'me', now, 'souq');
    expect(targets.map((t) => t.id)).toEqual(['step:souq', 'step:square']);
  });
});
