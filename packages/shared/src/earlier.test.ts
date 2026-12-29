import { describe, expect, it } from 'vitest';
import { notesForPlace, placeOfStep, plainName, samePlace, type StepNote } from './earlier';

const hotel = { lat: 59.4197, lng: 18.3353 };
/** Metres to the north of a place. */
const north = (metres: number) => ({ lat: hotel.lat + metres / 111_195, lng: hotel.lng });

describe('the same place again', () => {
  it('is the same spot, whatever it is called', () => {
    expect(
      samePlace({ name: 'Hotell Vaxholm', geo: hotel }, { name: 'WHV', geo: north(120) }),
    ).toBe(true);
    expect(samePlace({ geo: hotel }, { geo: north(200) })).toBe(false);
  });
  it('is the same name nearby, not a branch in another town', () => {
    const place = { name: 'Espresso House', geo: hotel };
    expect(samePlace(place, { name: 'espresso  house', geo: north(900) })).toBe(true);
    expect(samePlace(place, { name: 'Espresso House', geo: north(30_000) })).toBe(false);
  });
  it('goes by the name when one of them has no pin', () => {
    expect(samePlace({ name: 'Krog Ånkaret!' }, { name: 'krog ankaret', geo: hotel })).toBe(true);
    expect(samePlace({ name: 'Krog Ankaret' }, { name: 'Krog Fyren' })).toBe(false);
    expect(samePlace({}, {})).toBe(false);
    expect(samePlace({ name: '!' }, { name: '?' })).toBe(false);
  });
  it('compares names in any script', () => {
    expect(plainName('مطعم الشام')).not.toBe('');
    expect(samePlace({ name: 'Ресторан «Якорь»' }, { name: 'ресторан якорь' })).toBe(true);
  });
});

describe('where a step is', () => {
  it('is its place, or where a ride leaves from', () => {
    const config = { from: { name: 'Strömkajen', geo: hotel }, to: { name: 'Vaxholm' } };
    expect(placeOfStep({ type: 'transport', config })).toEqual(config.from);
    expect(placeOfStep({ type: 'meal', location: { name: 'Krog' }, config })).toEqual({
      name: 'Krog',
    });
    expect(placeOfStep({ type: 'gathering', config: {} })).toEqual({});
  });
});

describe('the notes for a step', () => {
  const note = (activityId: string, at: string, name = 'Krog Ankaret'): StepNote => ({
    activityId,
    text: activityId,
    at,
    title: { default: 'Lunch' },
    trip: { default: 'Kick-off' },
    place: { name },
  });
  const notes = [
    note('old', '2025-05-01T10:00:00.000Z'),
    note('newer', '2026-05-01T10:00:00.000Z'),
    note('elsewhere', '2026-05-02T10:00:00.000Z', 'Krog Fyren'),
  ];
  it('are about its place, the latest first, and never its own or a later one', () => {
    const ids = (activityId?: string, startAt?: string) =>
      notesForPlace(notes, { name: 'Krog Ankaret' }, activityId, startAt).map((n) => n.activityId);
    expect(ids()).toEqual(['newer', 'old']);
    expect(ids('newer')).toEqual(['old']);
    expect(ids(undefined, '2026-01-01T00:00:00.000Z')).toEqual(['old']);
    expect(notesForPlace(notes, {})).toEqual([]);
  });
});
