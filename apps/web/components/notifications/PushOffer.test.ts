import { describe, expect, it } from 'vitest';
import { pushOffer } from './PushOffer';

/**
 * When My Trip asks about notifications on this phone (docs/plans/web-push.md,
 * D4): from a week before the trip to its end, only where the phone can take
 * them and nobody has answered, quiet for 30 days after *Not now*.
 */
// As the timeline gives them: the first and last day's midnight in Stockholm, as instants.
const trip = {
  startDate: '2027-06-17T22:00:00.000Z',
  endDate: '2027-06-19T22:00:00.000Z',
  timeZone: 'Europe/Stockholm',
};
const at = (iso: string) => new Date(iso);
const base = {
  state: 'off' as const,
  available: true,
  trip,
  now: at('2027-06-15T10:00:00Z'),
  dismissedAt: null,
};

describe('the notifications card on My Trip', () => {
  it('shows from a week before the trip until its last day, in the trip’s time zone', () => {
    expect(pushOffer(base)).toBe('offer');
    expect(pushOffer({ ...base, now: at('2027-06-10T21:59:00Z') })).toBeNull();
    // Midnight in Stockholm on the 11th is 22:00 UTC on the 10th.
    expect(pushOffer({ ...base, now: at('2027-06-10T22:00:00Z') })).toBe('offer');
    expect(pushOffer({ ...base, now: at('2027-06-20T21:00:00Z') })).toBe('offer');
    expect(pushOffer({ ...base, now: at('2027-06-20T22:00:00Z') })).toBeNull();
  });

  it('asks only a phone that can answer, once the server can send', () => {
    expect(pushOffer({ ...base, state: 'install-first' })).toBe('install');
    for (const state of ['on', 'blocked', 'unsupported', 'production-only', null] as const)
      expect(pushOffer({ ...base, state })).toBeNull();
    expect(pushOffer({ ...base, available: null })).toBeNull();
    expect(pushOffer({ ...base, available: false })).toBeNull();
  });

  it('shows nothing for dates it cannot read, rather than failing', () => {
    expect(pushOffer({ ...base, trip: { ...trip, startDate: 'soon' } })).toBeNull();
  });

  it('keeps quiet for 30 days after Not now', () => {
    const now = base.now.getTime();
    expect(pushOffer({ ...base, dismissedAt: now - 29 * 86_400_000 })).toBeNull();
    expect(pushOffer({ ...base, dismissedAt: now - 31 * 86_400_000 })).toBe('offer');
  });
});
