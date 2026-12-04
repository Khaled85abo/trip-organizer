import { describe, expect, it } from 'vitest';
import { utcToZonedDate, zonedDateToUtc } from './time';

describe('zoned dates', () => {
  it('maps Stockholm midnight to UTC in summer and winter', () => {
    expect(zonedDateToUtc('2027-06-18', 'Europe/Stockholm').toISOString()).toBe(
      '2027-06-17T22:00:00.000Z',
    );
    expect(zonedDateToUtc('2027-01-10', 'Europe/Stockholm').toISOString()).toBe(
      '2027-01-09T23:00:00.000Z',
    );
  });

  it('handles zones east and west of UTC', () => {
    expect(zonedDateToUtc('2027-03-01', 'Asia/Dubai').toISOString()).toBe(
      '2027-02-28T20:00:00.000Z',
    );
    expect(zonedDateToUtc('2027-03-01', 'America/New_York').toISOString()).toBe(
      '2027-03-01T05:00:00.000Z',
    );
  });

  it('round-trips the calendar date', () => {
    for (const tz of [
      'Europe/Stockholm',
      'Asia/Dubai',
      'America/Los_Angeles',
      'Pacific/Auckland',
    ]) {
      expect(utcToZonedDate(zonedDateToUtc('2027-10-31', tz), tz)).toBe('2027-10-31');
    }
  });
});
