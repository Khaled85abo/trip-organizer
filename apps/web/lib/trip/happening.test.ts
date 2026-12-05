import { describe, expect, it } from 'vitest';
import { happeningTrip } from './happening';

// Trips store their first and last day as the start of that day in the trip's zone.
const trip = (id: string, start: string, end: string, status = 'planning') => ({
  id,
  startDate: start,
  endDate: end,
  timeZone: 'Europe/Stockholm',
  status,
});

describe('happeningTrip', () => {
  const kickOff = trip('kickoff', '2027-06-17T22:00:00.000Z', '2027-06-19T22:00:00.000Z', 'live');
  const later = trip('later', '2027-08-01T22:00:00.000Z', '2027-08-03T22:00:00.000Z');

  it('is the trip whose days include today in its own time zone', () => {
    // 00:30 on 18 June in Stockholm is still 17 June in UTC.
    expect(happeningTrip([later, kickOff], new Date('2027-06-17T22:30:00.000Z'))?.id).toBe(
      'kickoff',
    );
    // The last day counts until midnight there.
    expect(happeningTrip([kickOff], new Date('2027-06-20T21:30:00.000Z'))?.id).toBe('kickoff');
    expect(happeningTrip([kickOff], new Date('2027-06-20T22:30:00.000Z'))).toBeNull();
  });

  it('is nothing between trips, or for drafts and archived trips', () => {
    expect(happeningTrip([kickOff, later], new Date('2027-07-10T10:00:00.000Z'))).toBeNull();
    expect(
      happeningTrip(
        [trip('d', '2027-06-17T22:00:00.000Z', '2027-06-19T22:00:00.000Z', 'archived')],
        new Date('2027-06-18T10:00:00.000Z'),
      ),
    ).toBeNull();
  });

  it('prefers the trip that started last when two overlap', () => {
    const conference = trip('conf', '2027-06-18T22:00:00.000Z', '2027-06-18T22:00:00.000Z');
    expect(happeningTrip([kickOff, conference], new Date('2027-06-19T08:00:00.000Z'))?.id).toBe(
      'conf',
    );
  });
});
