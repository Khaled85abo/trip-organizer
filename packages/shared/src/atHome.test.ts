import { describe, expect, it } from 'vitest';
import {
  canReportLeg,
  homeLinkEnds,
  legInFocus,
  legPhase,
  legPhases,
  legShownByDefault,
  legToAsk,
} from './atHome';

const at = (time: string, day = 18) => new Date(`2027-06-${day}T${time}:00.000Z`);
const leg = (
  start = '10:00',
  end: string | null = '12:35',
  more: Partial<Parameters<typeof legPhase>[0]> = {},
  day = 18,
) => ({
  startAt: at(start, day).toISOString(),
  endAt: end ? at(end, day).toISOString() : null,
  delayMinutes: null,
  cancelled: false,
  onboardAt: null,
  arrivedAt: null,
  ...more,
});

describe('a journey for the people at home', () => {
  it('has landed only when the member said so', () => {
    const flight = leg();
    const over = (time: string, day?: number) => legPhase(flight, at(time, day));
    expect([over('06:59'), over('07:00'), over('10:00'), over('12:34')]).toEqual([
      'planned',
      'soon',
      'underway',
      'underway',
    ]);
    // By the plan it is down, and nobody has said so: never "arrived", however long it takes.
    expect([over('12:35'), over('23:00'), over('00:35', 19), over('12:00', 25)]).toEqual([
      'due',
      'due',
      'past',
      'past',
    ]);
    expect(
      legPhase(leg('10:00', '12:35', { arrivedAt: at('12:41').toISOString() }), at('12:45')),
    ).toBe('arrived');
    expect(
      legPhase(leg('10:00', '12:35', { onboardAt: at('09:40').toISOString() }), at('09:45')),
    ).toBe('onboard');
  });

  it('moves with a delay, and stays cancelled', () => {
    const late = leg('10:00', '12:35', { delayMinutes: 40 });
    expect(legPhase(late, at('10:30'))).toBe('soon');
    expect(legPhase(late, at('13:10'))).toBe('underway');
    expect(legPhase(late, at('13:15'))).toBe('due');
    expect(legPhase(leg('10:00', '12:35', { cancelled: true }), at('11:00'))).toBe('cancelled');
  });

  it('without an arrival time is under way, and then only a plan', () => {
    expect(legPhase(leg('10:00', null), at('20:00'))).toBe('underway');
    expect(legPhase(leg('10:00', null), at('22:00'))).toBe('past');
  });

  it('is told as a plan once the next one has begun', () => {
    const phases = (now: Date) =>
      legPhases([leg('08:00', '10:00'), leg('11:00', '13:00')], now).map((l) => l.phase);
    expect(phases(at('10:30'))).toEqual(['due', 'soon']);
    expect(phases(at('11:05'))).toEqual(['past', 'underway']);
  });

  it('opens the page with what matters now', () => {
    const focus = (now: Date, ...legs: ReturnType<typeof leg>[]) =>
      legInFocus(legPhases(legs, now), now)?.startAt;
    const first = leg('08:00', '10:00', { arrivedAt: at('10:05').toISOString() });
    const second = leg('12:00', '14:00');
    const home = leg('16:00', '18:00', {}, 20);
    // Just landed is the news, then the next plane, then it is calm until the way home.
    expect(focus(at('10:30'), first, second, home)).toBe(first.startAt);
    expect(focus(at('11:30'), first, second, home)).toBe(second.startAt);
    expect(focus(at('12:30'), first, second, home)).toBe(second.startAt);
    expect(focus(at('09:00', 19), first, home)).toBe(home.startAt);
    expect(focus(at('09:00', 24), first, home)).toBe(home.startAt);
    expect(legInFocus([], at('09:00'))).toBeNull();
  });

  it('asks the member one thing at a time, and never for long', () => {
    const flight = leg();
    expect(legToAsk(flight, at('07:59'))).toBeNull();
    expect(legToAsk(flight, at('08:00'))).toBe('onboard');
    const aboard = leg('10:00', '12:35', { onboardAt: at('09:40').toISOString() });
    expect(legToAsk(aboard, at('09:50'))).toBeNull();
    expect(legToAsk(aboard, at('10:00'))).toBe('arrived');
    expect(legToAsk(flight, at('12:40'))).toBe('arrived');
    expect(legToAsk(flight, at('00:40', 19))).toBeNull();
  });

  it('takes the member’s word from the planned time on, for a day', () => {
    const late = leg('10:00', '12:35', { delayMinutes: 40 });
    expect(canReportLeg(late, 'arrived', at('09:59'))).toBe(false);
    expect(canReportLeg(late, 'arrived', at('10:00'))).toBe(true);
    expect(canReportLeg(late, 'arrived', at('13:10', 19))).toBe(true);
    expect(canReportLeg(late, 'arrived', at('13:20', 19))).toBe(false);
    expect(canReportLeg(leg('10:00', '12:35', { cancelled: true }), 'arrived', at('11:00'))).toBe(
      false,
    );
  });

  it('shows the far ones by itself, and the tram only when asked', () => {
    const shown = (mode: 'flight' | 'tram' | 'car', hours: number | null) =>
      legShownByDefault(mode, at('10:00'), hours === null ? null : at(`${10 + hours}:00`));
    expect([shown('flight', null), shown('flight', 1)]).toEqual([true, true]);
    expect([shown('tram', 1), shown('tram', null)]).toEqual([false, false]);
    expect([shown('car', 1), shown('car', 2)]).toEqual([false, true]);
  });

  it('keeps the links until three days after the trip, or a later journey', () => {
    const lastDay = new Date('2027-06-20T00:00:00.000Z');
    expect(homeLinkEnds(lastDay, [leg()]).toISOString()).toBe('2027-06-24T00:00:00.000Z');
    expect(homeLinkEnds(lastDay, [leg('10:00', '12:00', {}, 23)]).toISOString()).toBe(
      '2027-06-26T12:00:00.000Z',
    );
  });
});
