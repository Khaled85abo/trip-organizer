import { describe, expect, it } from 'vitest';
import { auroraPossible, auroraTonight, magneticLatitude, type KpSlot } from './aurora';
import type { WeatherCondition } from './weather/scenes';
import type { WeatherHour } from './weather/moment';

const tromso = { lat: 69.65, lng: 18.96 };
const stockholm = { lat: 59.33, lng: 18.07 };
const dunedin = { lat: -45.87, lng: 170.5 };

const hour = (at: number, condition: WeatherCondition): WeatherHour => ({
  at: new Date(at).toISOString(),
  tempC: -6,
  condition,
  intensity: null,
  isDay: false,
  windMs: 2,
  gustMs: 4,
  precipMm: 0,
  precipChance: 0,
  source: 'forecast',
});
/** Two days of three-hour slots and of weather, from a day's start in UTC. */
function night(day: string, kp: number, sky: (h: number) => WeatherCondition = () => 'clear') {
  const start = Date.parse(`${day}T00:00:00Z`);
  const slots: KpSlot[] = Array.from({ length: 16 }, (_, i) => ({
    at: new Date(start + i * 3 * 3_600_000).toISOString(),
    kp,
  }));
  const hours = Array.from({ length: 48 }, (_, i) => hour(start + i * 3_600_000, sky(i)));
  return { slots, hours, now: new Date(`${day}T15:00:00Z`) };
}

describe('how far the lights reach', () => {
  it('follows the magnetic pole, not the map’s', () => {
    expect(magneticLatitude(tromso)).toBeCloseTo(67.5, 0);
    // Further south than Helsinki, and closer to the magnetic pole.
    expect(magneticLatitude({ lat: 55.95, lng: -3.19 })).toBeGreaterThan(
      magneticLatitude({ lat: 60.17, lng: 24.94 }),
    );
    expect(magneticLatitude(dunedin)).toBeLessThan(0);
  });
  it('leaves the rest of the world in peace', () => {
    const winter = new Date('2026-12-29T15:00:00Z');
    expect(auroraPossible(tromso, winter)).toBe(true);
    expect(auroraPossible(stockholm, winter)).toBe(true);
    // The midnight sun: there is nothing to ask.
    expect(auroraPossible(tromso, new Date('2026-06-21T15:00:00Z'))).toBe(false);
    for (const place of [
      { lat: 36.2, lng: 37.1 },
      { lat: 41.9, lng: 12.5 },
      { lat: 0, lng: 0 },
    ])
      expect(auroraPossible(place, winter)).toBe(false);
  });
});

describe('tonight', () => {
  it('is good in the far north on any clear, dark night', () => {
    expect(auroraTonight({ place: tromso, ...night('2026-12-29', 1) })).toMatchObject({
      chance: 'good',
      but: null,
      pole: 'north',
      // Solar midnight there is about 22:45 UTC.
      from: '2026-12-29T18:30:00.000Z',
      to: '2026-12-30T00:30:00.000Z',
    });
  });
  it('takes a storm further south, where it first stands low above the horizon', () => {
    const at = (kp: number) => auroraTonight({ place: stockholm, ...night('2026-12-29', kp) });
    expect(at(2)).toBeNull();
    expect(at(4)).toMatchObject({ chance: 'some', but: 'low' });
    expect(at(6)).toMatchObject({ chance: 'good', kp: 6 });
  });
  it('says when clouds are in the way, and finds the hours they are not', () => {
    const cloudy = night('2026-12-29', 3, () => 'snow');
    expect(auroraTonight({ place: tromso, ...cloudy })).toMatchObject({
      chance: 'some',
      but: 'clouds',
    });
    const clearing = night('2026-12-29', 3, (h) => (h >= 22 ? 'partly-cloudy' : 'cloudy'));
    expect(auroraTonight({ place: tromso, ...clearing })).toMatchObject({
      chance: 'good',
      from: '2026-12-29T22:00:00.000Z',
      to: '2026-12-30T00:30:00.000Z',
    });
    // Low above the horizon and behind clouds: nothing to wait for.
    const low = night('2026-12-29', 4, () => 'cloudy');
    expect(auroraTonight({ place: stockholm, ...low })).toBeNull();
  });
  it('does not promise what it does not know', () => {
    const { slots, now } = night('2026-12-29', 3);
    expect(auroraTonight({ place: tromso, slots, hours: [], now })).toMatchObject({
      chance: 'some',
      but: 'unknown',
    });
    expect(auroraTonight({ place: tromso, slots: [], hours: [], now })).toBeNull();
  });
  it('needs a dark sky', () => {
    expect(auroraTonight({ place: tromso, ...night('2026-06-21', 7) })).toBeNull();
    // The end of August in Stockholm: an hour or more is dark again.
    expect(auroraTonight({ place: stockholm, ...night('2026-08-28', 7) })).not.toBeNull();
  });
  it('knows the south, and stops when the night is over', () => {
    expect(auroraTonight({ place: dunedin, ...night('2026-06-21', 9) })).toMatchObject({
      pole: 'south',
    });
    const late = { ...night('2026-12-29', 3), now: new Date('2026-12-30T00:10:00Z') };
    expect(auroraTonight({ place: tromso, ...late })).toMatchObject({
      from: '2026-12-30T00:00:00.000Z',
    });
  });
});
