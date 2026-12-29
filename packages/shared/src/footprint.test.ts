import { describe, expect, it } from 'vitest';
import { footprintTotal, kgPerPerson, legMeters, lightestWay, wayTotal } from './footprint';
import { transportConfigSchema } from './modules/configs';

const stockholm = { lat: 59.3303, lng: 18.0586 };
const gothenburg = { lat: 57.7089, lng: 11.9746 };
const leg = (extra: object) =>
  transportConfigSchema.parse({
    mode: 'coach',
    from: { name: 'Stockholm', geo: stockholm },
    to: { name: 'Gothenburg', geo: gothenburg },
    ...extra,
  });

describe('the distance of a leg', () => {
  it('is the drawn way when there is one, a straight line and a detour otherwise', () => {
    const straight = legMeters('flight', stockholm, gothenburg);
    expect(Math.round(straight / 1000)).toBe(396);
    expect(legMeters('coach', stockholm, gothenburg)).toBeCloseTo(straight * 1.2);
    // Through Jönköping it is longer than either.
    const route = [
      [18.0586, 59.3303],
      [14.1618, 57.7826],
      [11.9746, 57.7089],
    ] as [number, number][];
    expect(Math.round(legMeters('coach', stockholm, gothenburg, route) / 1000)).toBe(414);
    // A flight does not follow a road, and its detour is in the factor.
    expect(legMeters('flight', stockholm, gothenburg, route)).toBe(straight);
  });
});

describe('the estimate for one person', () => {
  it('follows the published factors', () => {
    expect(kgPerPerson('train', 100_000)).toBeCloseTo(3.092);
    expect(kgPerPerson('coach', 100_000)).toBeCloseTo(3.948);
    expect(kgPerPerson('car', 100_000)).toBeCloseTo(8.2955);
    expect(kgPerPerson('car', 100_000, 4)).toBeCloseTo(4.14775);
    expect(kgPerPerson('walk', 5000)).toBe(0);
  });
  it('takes a flight by its length', () => {
    expect(kgPerPerson('flight', 400_000)).toBeCloseTo(91.712);
    expect(kgPerPerson('flight', 2_000_000)).toBeCloseTo(255.72);
    expect(kgPerPerson('flight', 8_000_000)).toBeCloseTo(1222.56);
  });
  it('is missing where there is no factor', () => {
    expect(kgPerPerson('boat', 1000)).toBeNull();
    expect(kgPerPerson('other', 1000)).toBeNull();
  });
});

describe('the leaf in the travel picker', () => {
  const ways = ['group', 'rideshare', 'own'] as const;
  it('is on the way that gives off least, by a fifth or more', () => {
    const config = leg({ travel: { group: true, rideshare: true, own: true, ownMode: 'flight' } });
    expect(lightestWay(config, ways)).toBe('group');
    const train = leg({ travel: { group: true, own: true, ownMode: 'train' } });
    expect(lightestWay(train, ['group', 'own'])).toBe('own');
  });
  it('stays away when ways are alike, unknown, or there is no choice', () => {
    expect(
      lightestWay(leg({ travel: { group: true, own: true, ownMode: 'coach' } }), ['group', 'own']),
    ).toBeNull();
    expect(lightestWay(leg({ travel: { group: true, own: true } }), ['group', 'own'])).toBeNull();
    expect(lightestWay(leg({}), ['group'])).toBeNull();
    expect(
      lightestWay(leg({ to: { name: 'Gothenburg' }, travel: { rideshare: true } }), [
        'group',
        'rideshare',
      ]),
    ).toBeNull();
    // Nothing gives off anything: no leaf either.
    expect(
      lightestWay(leg({ mode: 'walk', travel: { group: true, own: true, ownMode: 'bike' } }), [
        'group',
        'own',
      ]),
    ).toBeNull();
  });
});

describe('the total', () => {
  it('shares each car by those in it, and says which legs are missing', () => {
    const config = leg({ travel: { group: true, rideshare: true, own: true } });
    const meters = legMeters('car', stockholm, gothenburg);
    const rides = wayTotal(config, 'rideshare', 6, 2, null);
    // Two cars drive, whoever sits in them.
    expect(rides.kg).toBeCloseTo((meters / 1000) * 0.16591 * 2);
    const own = wayTotal(config, 'own', 1, 0, null);
    expect(own.kg).toBeNull();
    expect(footprintTotal([{ ways: [rides] }, { ways: [rides, own] }, { ways: [] }])).toEqual({
      kg: rides.kg! * 2,
      without: 2,
    });
  });
});
