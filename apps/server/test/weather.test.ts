import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  utcToZonedDate,
  zonedDateTimeToUtc,
  type PlaceWeather,
  type WeatherDay,
} from '@trip-organizer/shared';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Weather for a trip (docs/plans/weather-scenes.md#4-data), against a
 * stubbed Open-Meteo: the forecast for the days ahead, the recent past from
 * the forecast API, older days from the archive, typical weather from ten
 * years of records, all cached; a failing provider never fails the call; and
 * nothing but rounded places, a time zone and dates leaves the installation.
 */
const FORECAST = 'https://weather.test/v1/forecast';
const ARCHIVE = 'https://archive.test/v1/archive';
const ZONE = 'Europe/Stockholm';

let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let stranger: TestUser;
const calls: URL[] = [];
let failing = false;

/** Mornings clear, afternoons moderate rain; the temperature is the local hour minus five. */
const stub: typeof fetch = async (input) => {
  const url = new URL(String(input));
  calls.push(url);
  if (failing) throw new Error('provider down');
  const from = url.searchParams.get('start_date')!;
  const to = url.searchParams.get('end_date')!;
  const zone = url.searchParams.get('timezone')!;
  const unix = url.searchParams.get('timeformat') === 'unixtime';
  const time: (number | string)[] = [];
  const temperature: number[] = [];
  const code: number[] = [];
  for (
    let day = new Date(`${from}T12:00:00Z`);
    day.toISOString().slice(0, 10) <= to;
    day.setUTCDate(day.getUTCDate() + 1)
  ) {
    const date = day.toISOString().slice(0, 10);
    for (let h = 0; h < 24; h++) {
      const hh = String(h).padStart(2, '0');
      time.push(
        unix ? zonedDateTimeToUtc(date, `${hh}:00`, zone).getTime() / 1000 : `${date}T${hh}:00`,
      );
      temperature.push(h - 5);
      code.push(h < 12 ? 0 : 63);
    }
  }
  const n = time.length;
  return Response.json({
    hourly: {
      time,
      temperature_2m: temperature,
      weather_code: code,
      ...(unix
        ? {
            wind_speed_10m: Array(n).fill(3),
            wind_gusts_10m: Array(n).fill(6),
            precipitation: code.map((c) => (c ? 1.2 : 0)),
            ...(url.origin + url.pathname === FORECAST
              ? { precipitation_probability: Array(n).fill(70) }
              : {}),
          }
        : {}),
    },
  });
};

const today = () => utcToZonedDate(new Date(), ZONE);
const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const stockholm = { name: 'Stockholm', kind: 'city', geo: { lat: 59.32754, lng: 18.05431 } };

async function tripFrom(startIn: number, user = owner) {
  const start = addDays(today(), startIn);
  return (
    await t.ok(
      'createTrip',
      { ...sampleTrip, startDate: start, endDate: addDays(start, 1), destination: stockholm },
      user.session,
    )
  ).tripId as string;
}

const weather = async (tripId: string, user: TestUser = owner, params = {}) =>
  t.ok<{ enabled: boolean; today: string; places: PlaceWeather[] }>(
    'tripWeather',
    { tripId, ...params },
    user.session,
  );

const callsTo = (base: string) => calls.filter((u) => u.origin + u.pathname === base);
const noon = (day: WeatherDay) => day.hours.find((h) => h.at.endsWith('T11:00:00.000Z'))!;

beforeAll(async () => {
  t = await startTestServer({
    env: { WEATHER_URL: FORECAST, WEATHER_ARCHIVE_URL: ARCHIVE },
    fetch: stub,
  });
  [owner, anna, stranger] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('anna'),
    t.signIn('stranger'),
  ]);
});
afterAll(async () => t?.close());

describe('the days ahead', () => {
  let tripId: string;
  let first: Awaited<ReturnType<typeof weather>>;

  beforeAll(async () => {
    tripId = await tripFrom(1);
    await t.join(tripId, owner, anna);
    await t.ok(
      'saveActivity',
      {
        tripId,
        type: 'gathering',
        title: { default: 'Meet at Gamla Stan' },
        startAt: zonedDateTimeToUtc(addDays(today(), 1), '09:00', ZONE).toISOString(),
        location: { name: 'Gamla Stan', geo: { lat: 59.3251, lng: 18.0711 } },
        config: {},
      },
      owner.session,
    );
    first = await weather(tripId, anna);
  });

  it('come from the forecast, hour by hour, for every place of the trip', () => {
    expect(first.enabled).toBe(true);
    expect(first.today).toBe(today());
    expect(first.places.map((p) => p.key).sort()).toEqual(['59.33,18.05', '59.33,18.07']);
    const [day] = first.places[0]!.days;
    expect(day!.date).toBe(addDays(today(), 1));
    expect(day!.hours).toHaveLength(24);
    expect(day!.sunrise).toMatch(/Z$/);
    expect(noon(day!)).toMatchObject({
      tempC: 7,
      condition: 'rain',
      intensity: 'moderate',
      isDay: true,
      windMs: 3,
      precipChance: 70,
      source: 'forecast',
    });
    expect(day!.hours[2]).toMatchObject({ condition: 'clear', isDay: false });
  });

  it('send only rounded places, the time zone and dates', () => {
    const url = callsTo(FORECAST).at(-1)!;
    expect(url.searchParams.get('latitude')).toBe('59.33');
    expect([...url.searchParams.keys()].sort()).toEqual(
      [
        'latitude',
        'longitude',
        'hourly',
        'wind_speed_unit',
        'timeformat',
        'timezone',
        'start_date',
        'end_date',
      ].sort(),
    );
    const everything = calls.map(String).join(' ');
    for (const secret of ['olivia', 'anna', 'example.test', tripId, 'Gamla', 'Archipelago']) {
      expect(everything).not.toContain(secret);
    }
  });

  it('are cached: a second look asks the provider nothing', async () => {
    const before = calls.length;
    await weather(tripId, owner);
    expect(calls.length).toBe(before);
  });

  it('are for members only', async () => {
    expect((await t.call('tripWeather', { tripId }, stranger.session)).code).toBe(101);
    expect((await t.call('tripWeather', { tripId })).status).not.toBe(200);
  });

  it('keep the last answer for six hours when the provider fails, then go without', async () => {
    const age = async (hours: number) => {
      const rows = await t.api(
        'GET',
        `/classes/WeatherCache?where=${encodeURIComponent(JSON.stringify({ kind: 'forecast' }))}`,
        { master: true },
      );
      for (const row of rows.body.results as { objectId: string }[]) {
        await t.api('PUT', `/classes/WeatherCache/${row.objectId}`, {
          master: true,
          body: {
            fetchedAt: {
              __type: 'Date',
              iso: new Date(Date.now() - hours * 3_600_000).toISOString(),
            },
          },
        });
      }
    };
    failing = true;
    try {
      await age(2);
      const stale = await weather(tripId);
      expect(stale.places[0]!.days[0]!.hours).toHaveLength(24);
      await age(7);
      const none = await weather(tripId);
      expect(none.places[0]!.days[0]!.hours).toEqual([]);
      expect(none.places[0]!.days[0]!.sunrise).toBeTruthy();
    } finally {
      failing = false;
    }
    expect((await weather(tripId)).places[0]!.days[0]!.hours).toHaveLength(24);
  });
});

describe('days gone by', () => {
  it('come from the forecast API for the last week, and are recorded', async () => {
    const before = callsTo(ARCHIVE).length;
    const tripId = await tripFrom(-3);
    const res = await weather(tripId);
    const day = res.places[0]!.days[0]!;
    expect(noon(day).source).toBe('recorded');
    expect(callsTo(ARCHIVE).length).toBe(before);
  });

  it('come from the archive when older, kept day by day, on archived trips too', async () => {
    const tripId = await tripFrom(-40);
    await t.ok('setTripArchived', { tripId, archived: true }, owner.session);
    const before = callsTo(ARCHIVE).length;
    const res = await weather(tripId);
    expect(callsTo(ARCHIVE).length).toBe(before + 1);
    const url = callsTo(ARCHIVE).at(-1)!;
    expect(url.searchParams.get('start_date')).toBe(addDays(today(), -40));
    expect(url.searchParams.get('end_date')).toBe(addDays(today(), -39));
    expect(res.places[0]!.days.map((d) => d.hours.length)).toEqual([24, 24]);
    expect(noon(res.places[0]!.days[1]!)).toMatchObject({ source: 'recorded', precipChance: null });
    await weather(tripId);
    expect(callsTo(ARCHIVE).length).toBe(before + 1);
  });
});

describe('beyond the forecast', () => {
  it('is typical: ten whole years of records, summarised once per place', async () => {
    const tripId = await tripFrom(60);
    const before = callsTo(ARCHIVE).length;
    const res = await weather(tripId);
    const url = callsTo(ARCHIVE).at(-1)!;
    const lastYear = new Date().getUTCFullYear() - 1;
    expect(callsTo(ARCHIVE).length).toBe(before + 1);
    expect(url.searchParams.get('start_date')).toBe(`${lastYear - 9}-01-01`);
    expect(url.searchParams.get('end_date')).toBe(`${lastYear}-12-31`);
    const day = res.places[0]!.days[0]!;
    expect(day.hours).toHaveLength(24);
    expect(noon(day)).toMatchObject({ source: 'typical', condition: 'rain', precipChance: 100 });

    const later = await tripFrom(90);
    await weather(later);
    expect(callsTo(ARCHIVE).length).toBe(before + 1);
  });
});

describe('limits', () => {
  it('asks for at most a month, and the trip’s own days by default', async () => {
    const tripId = await tripFrom(1);
    const res = await weather(tripId, owner, {
      from: addDays(today(), 1),
      to: addDays(today(), 3),
    });
    expect(res.places[0]!.days.map((d) => d.date)).toEqual(
      [1, 2, 3].map((n) => addDays(today(), n)),
    );
    const tooLong = await t.call(
      'tripWeather',
      { tripId, from: addDays(today(), 1), to: addDays(today(), 40) },
      owner.session,
    );
    expect(tooLong.code).toBe(142);
  });

  it('keeps to the days around the trip (security-review-2.md, S43)', async () => {
    const tripId = await tripFrom(1);
    const before = callsTo(ARCHIVE).length;
    const res = await weather(tripId, owner, { from: '1901-01-01', to: '1901-01-20' });
    // Pulled to a week before the trip at the earliest; no archive call for 1901.
    const dates = res.places[0]!.days.map((d) => d.date);
    expect(dates[0]! >= addDays(today(), -6)).toBe(true);
    expect(callsTo(ARCHIVE).filter((u) => u.search.includes('1901')).length).toBe(0);
    expect(callsTo(ARCHIVE).length - before).toBeLessThanOrEqual(1);
  });

  it('allows 60 calls a minute', async () => {
    const tripId = await tripFrom(1);
    const statuses: number[] = [];
    for (let i = 0; i < 62; i++) {
      statuses.push((await t.call('tripWeather', { tripId }, owner.session)).status);
    }
    expect(statuses.filter((s) => s !== 200).length).toBeGreaterThan(0);
  });
});

describe('without a provider', () => {
  it('says weather is off', async () => {
    const off = await startTestServer();
    try {
      const user = await off.signIn('olivia');
      const tripId = (
        await off.ok('createTrip', { ...sampleTrip, destination: stockholm }, user.session)
      ).tripId;
      expect(await off.ok('tripWeather', { tripId }, user.session)).toMatchObject({
        enabled: false,
        places: [],
      });
    } finally {
      await off.close();
    }
  });
});
