import { describe, expect, it } from 'vitest';
import { changeDeadline, changedParts, stepFacts, suggestsConfirm } from './changeAsk';

const at = new Date('2027-06-18T06:00:00Z');
const bus = {
  type: 'transport',
  startAt: '2027-06-18T08:00:00Z',
  location: { name: 'Hotel', geo: { lat: 59.33, lng: 18.06 } },
  config: { mode: 'bus', from: { name: 'Hotel' }, to: { address: 'Kajen 4' } },
  status: 'planned',
};

describe('what a change is about', () => {
  it('reads the times, the place and the pickup', () => {
    expect(stepFacts(bus)).toEqual({
      startAt: '2027-06-18T08:00:00.000Z',
      place: 'Hotel',
      geo: { lat: 59.33, lng: 18.06 },
      from: 'Hotel',
      to: 'Kajen 4',
    });
    const now = stepFacts({
      ...bus,
      startAt: '2027-06-18T07:00:00Z',
      config: { mode: 'bus', from: { name: 'Station' }, to: { address: 'Kajen 4' } },
    });
    expect(changedParts(stepFacts(bus), now)).toEqual(['time', 'from']);
    expect(changedParts(now, now)).toEqual([]);
  });

  it('takes a pin nudged on the map for the same place, and a name for another', () => {
    const nudged = stepFacts({
      ...bus,
      location: { name: 'Hotel', geo: { lat: 59.3302, lng: 18.06 } },
    });
    const elsewhere = stepFacts({
      ...bus,
      location: { name: 'Hotel', geo: { lat: 59.34, lng: 18.06 } },
    });
    expect(changedParts(stepFacts(bus), nudged)).toEqual([]);
    expect(changedParts(stepFacts(bus), elsewhere)).toEqual(['place']);
    expect(changedParts(stepFacts(bus), stepFacts({ ...bus, location: { name: 'Pier' } }))).toEqual(
      ['place'],
    );
  });

  it('says only that it is cancelled, and what changed when it is on again', () => {
    const cancelled = stepFacts({ ...bus, status: 'cancelled', startAt: '2027-06-18T09:00:00Z' });
    expect(changedParts(stepFacts(bus), cancelled)).toEqual(['cancelled']);
    expect(changedParts(cancelled, stepFacts(bus))).toEqual(['cancelled', 'time']);
  });
});

describe('when it closes', () => {
  const from = stepFacts(bus);
  const later = stepFacts({ ...bus, startAt: '2027-06-20T08:00:00Z' });

  it('is as the step begins, by the earlier time still ahead', () => {
    expect(changeDeadline(from, later, at)?.toISOString()).toBe('2027-06-18T08:00:00.000Z');
    expect(changeDeadline(from, later, new Date('2027-06-19T00:00:00Z'))?.toISOString()).toBe(
      '2027-06-20T08:00:00.000Z',
    );
    expect(changeDeadline(from, later, new Date('2027-06-21T00:00:00Z'))).toBeNull();
  });

  it('suggests a confirm for a change within two days', () => {
    expect(suggestsConfirm(from, later, at)).toBe(true);
    expect(suggestsConfirm(from, later, new Date('2027-06-10T00:00:00Z'))).toBe(false);
    expect(suggestsConfirm(from, later, new Date('2027-06-21T00:00:00Z'))).toBe(false);
  });
});
