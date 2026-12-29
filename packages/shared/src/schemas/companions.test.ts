import { describe, expect, it } from 'vitest';
import { moduleArtKindOf } from '../modules/steps';
import { dismissPlanCheckInputSchema, mealCheckOpen, stampOpen } from './companions';

const at = (iso: string) => new Date(iso);

describe('companions’ time windows', () => {
  it('opens the meal check at the start and closes it three days after the end', () => {
    const meal = { startAt: '2027-06-18T10:00:00Z', endAt: '2027-06-18T11:00:00Z' };
    expect(mealCheckOpen(meal, at('2027-06-18T09:59:00Z'))).toBe(false);
    expect(mealCheckOpen(meal, at('2027-06-18T10:30:00Z'))).toBe(true);
    expect(mealCheckOpen(meal, at('2027-06-21T10:59:00Z'))).toBe(true);
    expect(mealCheckOpen(meal, at('2027-06-21T11:01:00Z'))).toBe(false);
    expect(mealCheckOpen({ ...meal, status: 'cancelled' }, at('2027-06-18T10:30:00Z'))).toBe(false);
  });

  it('stamps from half an hour before to two hours after', () => {
    const step = { startAt: '2027-06-18T10:00:00Z', endAt: '2027-06-18T11:00:00Z' };
    expect(stampOpen(step, at('2027-06-18T09:29:00Z'))).toBe(false);
    expect(stampOpen(step, at('2027-06-18T09:31:00Z'))).toBe(true);
    expect(stampOpen(step, at('2027-06-18T12:59:00Z'))).toBe(true);
    expect(stampOpen(step, at('2027-06-18T13:01:00Z'))).toBe(false);
    // Without an end, a step lasts an hour; all day, a day.
    expect(stampOpen({ startAt: step.startAt }, at('2027-06-18T12:59:00Z'))).toBe(true);
    expect(stampOpen({ startAt: step.startAt, allDay: true }, at('2027-06-19T11:00:00Z'))).toBe(
      true,
    );
  });

  it('takes only plain finding keys, and knows a module’s look', () => {
    const ok = (key: string) =>
      dismissPlanCheckInputSchema.safeParse({ tripId: 'abc', key }).success;
    expect(ok('holiday:2027-06-19')).toBe(true);
    expect(ok('tightTransfer:abc123:k9x')).toBe(true);
    expect(ok('holiday:<script>')).toBe(false);
    expect(moduleArtKindOf('meal', { mealKind: 'fika' })).toBe('coffee');
    expect(moduleArtKindOf('transport', { mode: 'boat' })).toBe('sailboat');
    expect(moduleArtKindOf('custom')).toBe('sparkles');
  });
});

describe('a queued stamp’s moment', () => {
  it('is the tap’s when believable, else the server’s', async () => {
    const { stampMoment } = await import('./companions');
    const now = new Date('2027-06-18T12:00:00Z');
    expect(stampMoment(undefined, now)).toEqual(now);
    expect(stampMoment('2027-06-18T09:00:00Z', now).toISOString()).toBe('2027-06-18T09:00:00.000Z');
    expect(stampMoment('2027-06-15T09:00:00Z', now)).toEqual(now);
    expect(stampMoment('2027-06-18T13:00:00Z', now)).toEqual(now);
    expect(stampMoment('2027-06-18T12:03:00Z', now)).toEqual(now);
  });
});
