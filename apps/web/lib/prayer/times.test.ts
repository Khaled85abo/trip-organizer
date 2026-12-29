import { describe, expect, it } from 'vitest';
import type { TimelineActivity } from '@/lib/parse/timeline';
import type { Point } from '@/lib/trip/points';
import { bearingDeg } from '@/lib/find/bearing';
import { methodFor, prayerMethods, readPrayer } from './settings';
import {
  isRamadan,
  KAABA,
  nextFastTime,
  nextPrayer,
  placeOf,
  prayerDay,
  prayers,
  tripDays,
} from './times';

const stockholm = { lat: 59.3293, lng: 18.0686 };
const aleppo = { lat: 36.2021, lng: 37.1343 };
const tokyo = { lat: 35.6762, lng: 139.6503 };
const honolulu = { lat: 21.3069, lng: -157.8583 };
const plain = { method: 'mwl', lateAsr: false } as const;
const clock = (at: Date, timeZone: string) =>
  at.toLocaleString('sv-SE', { timeZone, dateStyle: 'short', timeStyle: 'short' });

describe('prayer times', () => {
  it('fall on the asked day in order, wherever the place is and the phone was set', () => {
    for (const [place, zone] of [
      [stockholm, 'Europe/Stockholm'],
      [aleppo, 'Asia/Damascus'],
      [tokyo, 'Asia/Tokyo'],
      [honolulu, 'Pacific/Honolulu'],
    ] as const) {
      for (const date of ['2027-03-21', '2027-09-23', '2027-12-21']) {
        const { times } = prayerDay(date, place, plain);
        for (const prayer of prayers)
          expect(clock(times[prayer], zone).slice(0, 10), `${zone} ${prayer}`).toBe(date);
        const order = prayers.map((p) => times[p].getTime());
        expect([...order].sort((a, b) => a - b)).toEqual(order);
      }
    }
  });

  it('agree with an independent source', () => {
    // api.aladhan.com for Mecca on 1 January 2024 by Umm al-Qura, read on 2026-12-29.
    const { times } = prayerDay(
      '2024-01-01',
      { lat: 21.4225, lng: 39.8262 },
      { method: 'ummAlQura', lateAsr: false },
    );
    const expected = ['05:37', '06:58', '12:24', '15:28', '17:50', '19:20'];
    prayers.forEach((prayer, i) => {
      const shown = clock(times[prayer], 'Asia/Riyadh').slice(11);
      const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
      expect(Math.abs(minutes(shown) - minutes(expected[i]!)), prayer).toBeLessThanOrEqual(2);
    });
  });

  it('say when the night is too light for the usual rule, and still give times', () => {
    const june = prayerDay('2027-06-21', stockholm, plain);
    expect(june.lightNight).toBe(true);
    expect(june.times.fajr.getTime()).toBeLessThan(june.times.sunrise.getTime());
    expect(prayerDay('2027-12-21', stockholm, plain).lightNight).toBe(false);
    expect(prayerDay('2027-06-21', aleppo, plain).lightNight).toBe(false);
    // Kiruna: the sun does not set at all.
    const kiruna = prayerDay('2027-06-21', { lat: 67.8558, lng: 20.2253 }, plain);
    expect(kiruna.lightNight).toBe(true);
    for (const prayer of prayers) expect(kiruna.times[prayer].getTime(), prayer).not.toBeNaN();
  });

  it('put the later Asr later, and Isha later in Ramadan by Umm al-Qura', () => {
    const early = prayerDay('2027-06-18', aleppo, plain).times.asr;
    const late = prayerDay('2027-06-18', aleppo, { ...plain, lateAsr: true }).times.asr;
    expect(late.getTime() - early.getTime()).toBeGreaterThan(30 * 60_000);
    expect(isRamadan('2027-02-15')).toBe(true);
    expect(isRamadan('2027-06-18')).toBe(false);
    const gap = (date: string) => {
      const { times } = prayerDay(date, KAABA, { method: 'ummAlQura', lateAsr: false });
      return Math.round((times.isha.getTime() - times.maghrib.getTime()) / 60_000);
    };
    expect(gap('2027-02-15')).toBe(120);
    expect(gap('2027-06-18')).toBe(90);
  });

  it('tell what is next, over midnight too', () => {
    const today = prayerDay('2027-03-21', aleppo, plain);
    const tomorrow = prayerDay('2027-03-22', aleppo, plain);
    const at = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
    // After Fajr comes Dhuhr: the sun rising is not a prayer.
    expect(nextPrayer(today, tomorrow, at(today.times.fajr, 1)).prayer).toBe('dhuhr');
    expect(nextPrayer(today, tomorrow, at(today.times.isha, 1))).toEqual({
      prayer: 'fajr',
      at: tomorrow.times.fajr,
    });
    expect(nextFastTime(today, tomorrow, at(today.times.fajr, -5)).kind).toBe('suhoor');
    expect(nextFastTime(today, tomorrow, at(today.times.asr, 0)).kind).toBe('iftar');
    expect(nextFastTime(today, tomorrow, at(today.times.maghrib, 1))).toEqual({
      kind: 'suhoor',
      at: tomorrow.times.fajr,
    });
  });

  it('are for where the plan says the member is', () => {
    const step = (id: string, startAt: string, name: string, extra: object = {}) =>
      ({
        joined: true,
        activity: { id, startAt, status: 'planned', location: { name, geo: aleppo } },
        ...extra,
      }) as unknown as Point;
    const points = [
      step('a', '2027-06-18T06:00:00Z', 'Hotel'),
      step('b', '2027-06-18T09:00:00Z', 'Not mine', { joined: false }),
      step('c', '2027-06-18T12:00:00Z', 'Citadel'),
    ];
    const home = { geo: stockholm, name: 'Home' };
    const at = (iso: string) => placeOf(points, new Date(iso), home)?.name;
    expect(at('2027-06-18T10:00:00Z')).toBe('Hotel');
    expect(at('2027-06-18T13:00:00Z')).toBe('Citadel');
    expect(at('2027-06-17T13:00:00Z')).toBe('Hotel');
    expect(placeOf([], new Date(), home)).toBe(home);
    const c = { activity: { location: null } } as unknown as TimelineActivity;
    expect(placeOf([{ joined: true, ...c } as unknown as Point], new Date(), null)).toBeNull();
    const trip = {
      startDate: '2027-06-17T22:00:00Z',
      endDate: '2027-06-19T22:00:00Z',
      timeZone: 'Europe/Stockholm',
    };
    expect(tripDays(trip)).toEqual(['2027-06-18', '2027-06-19', '2027-06-20']);
  });

  it('follow the country’s usual method, and the member’s own choices', () => {
    expect(methodFor('TR')).toBe('turkey');
    expect(methodFor('SE')).toBe('mwl');
    expect(methodFor(null)).toBe('mwl');
    for (const method of prayerMethods)
      expect(prayerDay('2027-06-18', aleppo, { method, lateAsr: false }).times.isha).toBeInstanceOf(
        Date,
      );
    expect(readPrayer('{"shown":true,"method":"nonsense"}')).toEqual({
      shown: true,
      fasting: false,
      method: null,
      lateAsr: false,
    });
    expect(readPrayer('not json').shown).toBe(false);
    // The Qibla from Stockholm is to the south-east.
    expect(Math.round(bearingDeg(stockholm, KAABA))).toBe(148);
  });
});
