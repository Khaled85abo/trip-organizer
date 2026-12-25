import { describe, expect, it } from 'vitest';
import type { Point } from '@/lib/trip/points';
import { planDays } from './days';

/** Only what the planner's days read of a point. */
const point = (id: string, day: string, time: string) =>
  ({ activity: { id, startAt: `${day}T${time}:00.000Z` }, day }) as unknown as Point;

const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe('path planner days', () => {
  it('gives every trip day a page, an empty one too, with the plus after the last step', () => {
    const days = planDays(
      [point('lunch', '2027-06-18', '10:00')],
      '2027-06-18',
      '2027-06-20',
      true,
    );
    expect(days.map((d) => [d.day, d.n])).toEqual([
      ['2027-06-18', 1],
      ['2027-06-19', 2],
      ['2027-06-20', 3],
    ]);
    expect(ids(days[0]!.items)).toEqual(['lunch', 'add-2027-06-18']);
    expect(ids(days[1]!.items)).toEqual(['add-2027-06-19']);
  });

  it('puts a step between the two it starts between', () => {
    const days = planDays(
      [
        point('dinner', '2027-06-18', '17:00'),
        point('breakfast', '2027-06-18', '06:00'),
        point('lunch', '2027-06-18', '10:00'),
      ],
      '2027-06-18',
      '2027-06-18',
      true,
    );
    expect(ids(days[0]!.items)).toEqual(['breakfast', 'lunch', 'dinner', 'add-2027-06-18']);
  });

  it('adds the days outside the trip that have steps, without a day number', () => {
    const days = planDays(
      [point('kickoff', '2027-06-10', '16:00'), point('reunion', '2027-07-01', '16:00')],
      '2027-06-18',
      '2027-06-18',
      true,
    );
    expect(days.map((d) => [d.day, d.n])).toEqual([
      ['2027-06-10', null],
      ['2027-06-18', 1],
      ['2027-07-01', null],
    ]);
  });

  it('has no plus on an archived trip', () => {
    const days = planDays(
      [point('lunch', '2027-06-18', '10:00')],
      '2027-06-18',
      '2027-06-19',
      false,
    );
    expect(ids(days[0]!.items)).toEqual(['lunch']);
    expect(days[1]!.items).toEqual([]);
  });
});
