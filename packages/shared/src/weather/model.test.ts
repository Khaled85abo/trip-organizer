import { describe, expect, it } from 'vitest';
import { resolveCondition, windLeanDeg, wmoCodes, WEATHER_THRESHOLDS } from './conditions';
import {
  hourAt,
  placeKey,
  roundPlace,
  seasonAt,
  tripWeatherInputSchema,
  weatherMoment,
  weatherPlace,
  weatherSourceFor,
  type WeatherHour,
} from './moment';
import { sameScene, sceneStateFor } from './state';
import { isGlowing, lightAt, sunElevation, sunTimes } from './sun';
import { summariseTypical, typicalAt, weekOfYear } from './typical';

const stockholm = { lat: 59.3275, lng: 18.0543 };
const tromso = { lat: 69.6496, lng: 18.956 };
const sydney = { lat: -33.8688, lng: 151.2093 };

const minutesOff = (actual: Date | null, expectedIso: string) =>
  Math.abs((actual?.getTime() ?? NaN) - Date.parse(expectedIso)) / 60_000;

describe('conditions', () => {
  it('map every WMO code Open-Meteo uses, and an unknown one to cloudy', () => {
    const expected: Record<number, string> = {
      0: 'clear',
      1: 'clear',
      2: 'partly-cloudy',
      3: 'cloudy',
      45: 'fog',
      48: 'fog',
      51: 'rain',
      53: 'rain',
      55: 'rain',
      56: 'sleet',
      57: 'sleet',
      61: 'rain',
      63: 'rain',
      65: 'rain',
      66: 'sleet',
      67: 'sleet',
      71: 'snow',
      73: 'snow',
      75: 'snow',
      77: 'snow',
      80: 'rain',
      81: 'rain',
      82: 'rain',
      85: 'snow',
      86: 'snow',
      95: 'thunderstorm',
      96: 'thunderstorm',
      99: 'thunderstorm',
    };
    expect(wmoCodes.sort((a, b) => a - b)).toEqual(Object.keys(expected).map(Number));
    for (const [code, condition] of Object.entries(expected)) {
      expect(resolveCondition({ code: Number(code) }).condition, `code ${code}`).toBe(condition);
    }
    expect(resolveCondition({ code: 42 })).toEqual({ condition: 'cloudy', intensity: null });
  });

  it('grade rain, sleet and snow; drizzle and snow grains are light', () => {
    const intensity = (code: number) => resolveCondition({ code }).intensity;
    expect([51, 53, 55, 61, 80, 71, 85, 77].map(intensity)).toEqual(Array(8).fill('light'));
    expect([63, 81, 73].map(intensity)).toEqual(['moderate', 'moderate', 'moderate']);
    expect([65, 82, 75, 86].map(intensity)).toEqual(['heavy', 'heavy', 'heavy', 'heavy']);
    expect(intensity(0)).toBeNull();
  });

  it('turn a fair hour windy at 8 m/s mean or 14 m/s gusts, never a wet or foggy one', () => {
    const { windyMeanMs, windyGustMs } = WEATHER_THRESHOLDS;
    expect(resolveCondition({ code: 0, windMs: windyMeanMs - 0.1 }).condition).toBe('clear');
    expect(resolveCondition({ code: 0, windMs: windyMeanMs }).condition).toBe('windy');
    expect(resolveCondition({ code: 3, gustMs: windyGustMs - 0.1 }).condition).toBe('cloudy');
    expect(resolveCondition({ code: 2, gustMs: windyGustMs }).condition).toBe('windy');
    expect(resolveCondition({ code: 63, windMs: 20, gustMs: 30 }).condition).toBe('rain');
    expect(resolveCondition({ code: 45, windMs: 12 }).condition).toBe('fog');
  });

  it('lean rain and snow with the wind, up to 35°', () => {
    expect(windLeanDeg(0)).toBe(0);
    expect(windLeanDeg(null)).toBe(0);
    expect(windLeanDeg(10)).toBe(18);
    expect(windLeanDeg(20)).toBe(35);
    expect(windLeanDeg(40)).toBe(35);
  });
});

describe('the sun', () => {
  it('rises and sets in Stockholm as the almanac says, within a few minutes', () => {
    const winter = sunTimes('2026-12-15', stockholm);
    expect(minutesOff(winter.sunrise, '2026-12-15T07:42:00Z')).toBeLessThan(5);
    expect(minutesOff(winter.sunset, '2026-12-15T13:48:00Z')).toBeLessThan(5);
    const summer = sunTimes('2027-06-21', stockholm);
    expect(minutesOff(summer.sunrise, '2027-06-21T01:31:00Z')).toBeLessThan(5);
    expect(minutesOff(summer.sunset, '2027-06-21T20:08:00Z')).toBeLessThan(5);
  });

  it('handles the far east and the south: Sydney’s winter day starts the evening before in UTC', () => {
    const day = sunTimes('2027-06-21', sydney);
    expect(minutesOff(day.sunrise, '2027-06-20T21:00:00Z')).toBeLessThan(5);
    expect(minutesOff(day.sunset, '2027-06-21T06:54:00Z')).toBeLessThan(5);
  });

  it('says it is dark at 15:00 in Stockholm in December, light at noon', () => {
    expect(lightAt(new Date('2026-12-15T11:00:00Z'), stockholm)).toBe('day');
    expect(lightAt(new Date('2026-12-15T14:00:00Z'), stockholm)).toBe('night');
  });

  it('knows polar night and midnight sun, and lets the elevation decide there', () => {
    expect(sunTimes('2026-12-15', tromso)).toEqual({ sunrise: null, sunset: null, polar: 'night' });
    expect(sunTimes('2027-06-21', tromso)).toEqual({ sunrise: null, sunset: null, polar: 'day' });
    expect(lightAt(new Date('2026-12-15T11:00:00Z'), tromso)).toBe('night');
    expect(lightAt(new Date('2027-06-20T23:00:00Z'), tromso)).toBe('day');
    expect(sunElevation(new Date('2027-06-21T11:00:00Z'), stockholm)).toBeGreaterThan(50);
  });

  it('glows for the first hour after sunrise and the last before sunset', () => {
    const sun = { sunrise: '2027-06-21T01:31:00Z', sunset: '2027-06-21T20:08:00Z' };
    expect(isGlowing(new Date('2027-06-21T02:00:00Z'), sun)).toBe(true);
    expect(isGlowing(new Date('2027-06-21T03:00:00Z'), sun)).toBe(false);
    expect(isGlowing(new Date('2027-06-21T19:30:00Z'), sun)).toBe(true);
    expect(isGlowing(new Date('2027-06-21T20:30:00Z'), sun)).toBe(false);
    expect(isGlowing(new Date('2027-06-21T12:00:00Z'), { sunrise: null, sunset: null })).toBe(
      false,
    );
  });
});

describe('seasons', () => {
  it('follow the date in the trip’s time zone', () => {
    const at = (iso: string) => seasonAt(new Date(iso), 'Europe/Stockholm', stockholm.lat);
    expect(at('2027-04-24T10:00:00Z')).toBe('spring');
    expect(at('2027-07-10T10:00:00Z')).toBe('summer');
    expect(at('2027-10-10T10:00:00Z')).toBe('autumn');
    expect(at('2027-01-10T10:00:00Z')).toBe('winter');
    // 00:30 on 1 March in Stockholm, still February in UTC.
    expect(at('2027-02-28T23:30:00Z')).toBe('spring');
  });

  it('turn six months round south of the equator', () => {
    const at = (iso: string) => seasonAt(new Date(iso), 'Australia/Sydney', sydney.lat);
    expect(at('2027-12-24T02:00:00Z')).toBe('summer');
    expect(at('2027-07-10T02:00:00Z')).toBe('winter');
    expect(at('2027-10-10T02:00:00Z')).toBe('spring');
    expect(at('2027-04-10T02:00:00Z')).toBe('autumn');
  });
});

describe('a step’s weather', () => {
  it('comes from its place, else the destination, else nowhere', () => {
    expect(weatherPlace(stockholm, sydney)).toBe(stockholm);
    expect(weatherPlace(null, sydney)).toBe(sydney);
    expect(weatherPlace(undefined, null)).toBeNull();
  });

  it('is rounded to about a kilometre before it leaves the installation', () => {
    expect(roundPlace({ lat: 59.32754, lng: 18.05431 })).toEqual({ lat: 59.33, lng: 18.05 });
    expect(placeKey(stockholm)).toBe('59.33,18.05');
    expect(placeKey({ lat: -33.8, lng: 151 })).toBe('-33.80,151.00');
  });

  it('is recorded before today, forecast for 16 days, typical after', () => {
    expect(weatherSourceFor('2026-12-14', '2026-12-15')).toBe('recorded');
    expect(weatherSourceFor('2026-12-15', '2026-12-15')).toBe('forecast');
    expect(weatherSourceFor('2026-12-30', '2026-12-15')).toBe('forecast');
    expect(weatherSourceFor('2026-12-31', '2026-12-15')).toBe('typical');
  });

  it('is for its start, for now while it is happening, and for midday when all day', () => {
    const lunch = { startAt: '2027-04-24T10:30:00.000Z', endAt: '2027-04-24T11:30:00.000Z' };
    const before = new Date('2027-04-24T08:00:00Z');
    const during = new Date('2027-04-24T11:05:00Z');
    expect(weatherMoment(lunch, 'Europe/Stockholm', before).toISOString()).toBe(lunch.startAt);
    expect(weatherMoment(lunch, 'Europe/Stockholm', during)).toBe(during);
    expect(
      weatherMoment(
        { startAt: '2027-04-23T22:00:00Z', endAt: null, allDay: true },
        'Europe/Stockholm',
        before,
      ).toISOString(),
    ).toBe('2027-04-24T10:00:00.000Z');
  });

  it('reads the hour a moment falls in, half-hour time zones included', () => {
    const hours = ['05:30', '06:30', '07:30'].map(
      (t) => ({ at: `2027-01-10T${t}:00.000Z` }) as WeatherHour,
    );
    expect(hourAt(hours, new Date('2027-01-10T06:45:00Z'))?.at).toContain('06:30');
    expect(hourAt(hours, new Date('2027-01-10T04:00:00Z'))?.at).toContain('05:30');
    expect(hourAt(hours, new Date('2027-01-10T23:00:00Z'))?.at).toContain('07:30');
    expect(hourAt([], new Date())).toBeNull();
  });

  it('is asked for at most a month at a time', () => {
    const ok = { tripId: 'abc', from: '2027-01-01', to: '2027-01-31' };
    expect(tripWeatherInputSchema.safeParse(ok).success).toBe(true);
    expect(tripWeatherInputSchema.safeParse({ ...ok, to: '2027-02-01' }).success).toBe(false);
    expect(tripWeatherInputSchema.safeParse({ ...ok, to: '2026-12-31' }).success).toBe(false);
  });
});

describe('typical weather', () => {
  it('numbers the weeks of the year 0–52', () => {
    expect(weekOfYear('2027-01-01')).toBe(0);
    expect(weekOfYear('2027-01-08')).toBe(1);
    expect(weekOfYear('2027-12-31T23:00')).toBe(52);
    expect(weekOfYear('2028-12-31')).toBe(52);
  });

  it('takes the median temperature and the most frequent family, then its commonest kind', () => {
    const at = (year: number, code: number, tempC: number) => ({
      time: `${year}-01-03T12:00`,
      tempC,
      code,
    });
    // Fair (3 clear + 2 partly cloudy) beats 4 cloudy hours; one wet hour in ten.
    const hours = [
      at(2017, 0, -4),
      at(2018, 0, -2),
      at(2019, 1, 0),
      at(2020, 2, 1),
      at(2021, 2, 2),
      at(2022, 3, 3),
      at(2023, 3, 3),
      at(2024, 3, 4),
      at(2025, 3, 5),
      at(2026, 71, -6),
      { time: '2026-01-03T13:00', tempC: null, code: 3 },
    ];
    const summary = summariseTypical(hours, 10);
    expect(summary.weeks[0]![12]).toEqual({
      tempC: 1.5,
      condition: 'clear',
      intensity: null,
      wetShare: 0.1,
    });
    expect(summary.weeks[0]![13]).toBeNull();
    expect(summary.weeks).toHaveLength(53);
  });

  it('borrows from a neighbouring week when one has no records', () => {
    const summary = summariseTypical([{ time: '2027-01-10T08:00', tempC: 2, code: 61 }], 1);
    expect(typicalAt(summary, '2027-01-10', 8)).toMatchObject({ condition: 'rain', tempC: 2 });
    expect(typicalAt(summary, '2027-01-17', 8)?.intensity).toBe('light');
    expect(typicalAt(summary, '2027-06-01', 8)).toBeNull();
  });
});

describe('the scene state', () => {
  const hour = (over: Partial<WeatherHour> = {}): WeatherHour => ({
    at: '2026-12-15T13:00:00.000Z',
    tempC: -2,
    condition: 'clear',
    intensity: null,
    isDay: true,
    windMs: 3,
    gustMs: 6,
    precipMm: 0,
    precipChance: 0,
    source: 'forecast',
    ...over,
  });

  it('is night to the minute after sunset, though the hour began in daylight', () => {
    const state = sceneStateFor({
      hour: hour(),
      day: { sunrise: '2026-12-15T07:42:00Z', sunset: '2026-12-15T13:48:00Z' },
      at: new Date('2026-12-15T13:50:00Z'),
      timeZone: 'Europe/Stockholm',
      lat: stockholm.lat,
    });
    expect(state).toMatchObject({
      condition: 'clear',
      light: 'night',
      season: 'winter',
      plate: 'snow-night-winter',
      glow: false,
      tempC: -2,
    });
  });

  it('glows on a summer evening, leans the rain with the wind, and follows the south’s seasons', () => {
    const evening = sceneStateFor({
      hour: hour({
        condition: 'rain',
        intensity: 'moderate',
        windMs: 10,
        at: '2027-06-21T19:00:00Z',
      }),
      day: { sunrise: '2027-06-21T01:31:00Z', sunset: '2027-06-21T20:08:00Z' },
      at: new Date('2027-06-21T19:30:00Z'),
      timeZone: 'Europe/Stockholm',
      lat: stockholm.lat,
    });
    expect(evening).toMatchObject({
      light: 'day',
      glow: true,
      leanDeg: 18,
      plate: 'rain-day-green',
    });

    const sydneyJune = sceneStateFor({
      hour: hour({ at: '2027-06-21T02:00:00Z' }),
      day: { sunrise: '2027-06-20T21:00:00Z', sunset: '2027-06-21T06:54:00Z' },
      at: new Date('2027-06-21T02:00:00Z'),
      timeZone: 'Australia/Sydney',
      lat: sydney.lat,
    });
    expect(sydneyJune).toMatchObject({ season: 'winter', plate: 'clear-day-winter' });
  });

  it('uses the hour’s own day flag where the sun neither rises nor sets', () => {
    const polar = sceneStateFor({
      hour: hour({ isDay: false }),
      day: { sunrise: null, sunset: null },
      at: new Date('2026-12-15T11:00:00Z'),
      timeZone: 'Europe/Oslo',
      lat: tromso.lat,
    });
    expect(polar.light).toBe('night');
  });

  it('counts as the same scene when only the temperature changes', () => {
    const base = sceneStateFor({
      hour: hour(),
      day: { sunrise: null, sunset: null },
      at: new Date('2026-12-15T11:00:00Z'),
      timeZone: 'Europe/Stockholm',
      lat: stockholm.lat,
    });
    expect(sameScene(base, { ...base, tempC: 5 })).toBe(true);
    expect(sameScene(base, { ...base, condition: 'snow' })).toBe(false);
    expect(sameScene(null, null)).toBe(true);
    expect(sameScene(base, null)).toBe(false);
  });
});
