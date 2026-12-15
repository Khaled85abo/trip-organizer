import { describe, expect, it } from 'vitest';
import type { WeatherHour } from '@trip-organizer/shared';
import { stepWeather, type TripWeatherAnswer } from './stepWeather';

const tz = 'Europe/Stockholm';
const stockholm = { lat: 59.33, lng: 18.05 };
const gamlaStan = { lat: 59.3251, lng: 18.0711 };

const hour = (at: string, over: Partial<WeatherHour> = {}): WeatherHour => ({
  at,
  tempC: 12,
  condition: 'rain',
  intensity: 'moderate',
  isDay: true,
  windMs: 4,
  gustMs: 8,
  precipMm: 1,
  precipChance: 80,
  source: 'forecast',
  ...over,
});

const answer: TripWeatherAnswer = {
  enabled: true,
  timeZone: tz,
  today: '2027-04-24',
  places: [
    {
      key: '59.33,18.05',
      place: stockholm,
      days: [
        {
          date: '2027-04-24',
          sunrise: '2027-04-24T03:20:00.000Z',
          sunset: '2027-04-24T18:40:00.000Z',
          hours: [
            hour('2027-04-24T10:00:00.000Z'),
            hour('2027-04-24T11:00:00.000Z', { condition: 'clear', intensity: null, tempC: 16 }),
            hour('2027-04-24T19:00:00.000Z', {
              condition: 'clear',
              intensity: null,
              isDay: false,
              tempC: 8,
            }),
          ],
        },
      ],
    },
    { key: '59.33,18.07', place: { lat: 59.33, lng: 18.07 }, days: [] },
  ],
};

const lunch = { startAt: '2027-04-24T10:30:00.000Z', endAt: '2027-04-24T11:30:00.000Z' };
const before = new Date('2027-04-24T07:00:00Z');

describe('a step’s weather', () => {
  it('is the hour its start falls in, at the destination when the step has no place', () => {
    const w = stepWeather(answer, lunch, stockholm, tz, before)!;
    expect(w.hour.at).toBe('2027-04-24T10:00:00.000Z');
    expect(w.state).toMatchObject({ condition: 'rain', light: 'day', season: 'spring', tempC: 12 });
  });

  it('follows the current hour while the step is happening', () => {
    const w = stepWeather(answer, lunch, stockholm, tz, new Date('2027-04-24T11:10:00Z'))!;
    expect(w.state).toMatchObject({ condition: 'clear', tempC: 16, plate: 'bright-day-spring' });
  });

  it('is night after sunset', () => {
    const evening = { startAt: '2027-04-24T19:15:00.000Z', endAt: null };
    expect(stepWeather(answer, evening, stockholm, tz, before)?.state.light).toBe('night');
  });

  it('uses the step’s own place, and is unknown without an answer for it', () => {
    expect(stepWeather(answer, { ...lunch, geo: gamlaStan }, stockholm, tz, before)).toBeNull();
    expect(stepWeather(answer, lunch, null, tz, before)).toBeNull();
    expect(stepWeather({ ...answer, enabled: false }, lunch, stockholm, tz, before)).toBeNull();
    expect(stepWeather(undefined, lunch, stockholm, tz, before)).toBeNull();
    expect(
      stepWeather(
        answer,
        { startAt: '2027-04-26T10:00:00.000Z', endAt: null },
        stockholm,
        tz,
        before,
      ),
    ).toBeNull();
  });
});
