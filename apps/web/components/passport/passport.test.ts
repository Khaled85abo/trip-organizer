import { describe, expect, it } from 'vitest';
import type { MyResponse, TimelineAction } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { didStepTodo, earlyChooser } from '@/lib/passport/rules';
import { stampTilt } from './InkStamp';

const point = (deadline: string, answeredAt?: string) =>
  ({
    actions: [{ id: 'a', kind: 'choose', deadline } as TimelineAction],
    responses: new Map<string, MyResponse>(
      answeredAt
        ? [['a', { id: 'r', actionId: 'a', status: 'done', value: {}, at: answeredAt }]]
        : [],
    ),
  }) as unknown as Point;

describe('passport', () => {
  it('gives the Early chooser stamp only when every choice came before it closed', () => {
    expect(earlyChooser([point('2027-06-17T16:00:00Z', '2027-06-10T08:00:00Z')])).toBe(true);
    expect(earlyChooser([point('2027-06-17T16:00:00Z', '2027-06-18T08:00:00Z')])).toBe(false);
    expect(earlyChooser([point('2027-06-17T16:00:00Z')])).toBe(false);
    expect(earlyChooser([])).toBe(false);
  });

  it('counts only the step’s own to-dos, not the member’s other answers', () => {
    const answered = point('2027-06-17T16:00:00Z', '2027-06-10T08:00:00Z');
    expect(didStepTodo(answered)).toBe(true);
    // Same answers map, but a step without that action: not done.
    expect(didStepTodo({ ...answered, actions: [] } as unknown as Point)).toBe(false);
  });

  it('tilts each stamp a little, always the same way', () => {
    expect(stampTilt('abc')).toBe(stampTilt('abc'));
    for (const id of ['a', 'b', 'xyz123', 'Q9'])
      expect(Math.abs(stampTilt(id))).toBeLessThanOrEqual(8);
  });
});
