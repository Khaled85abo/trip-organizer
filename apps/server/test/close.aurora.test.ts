import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseKp } from '../src/cloud/dayOf/aurora';
import { startTestServer, type TestServer, type TestUser } from './harness';

/** The forecast of northern lights (docs/plans/close-at-hand.md, section 7). */
let t: TestServer;
let anna: TestUser;
const calls: { url: string; body: unknown }[] = [];
const HOUR = 3_600_000;
const tag = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString().slice(0, 19);
const rows = [
  { time_tag: tag(-48), kp: 5, observed: 'observed', noaa_scale: 'G1' },
  { time_tag: tag(-1), kp: 2.33, observed: 'estimated', noaa_scale: null },
  { time_tag: tag(2), kp: 4.67, observed: 'predicted', noaa_scale: null },
];

beforeAll(async () => {
  t = await startTestServer({
    env: { AURORA_URL: 'https://noaa.test/kp.json' },
    fetch: async (input, init) => {
      calls.push({ url: String(input), body: init?.body });
      return Response.json(rows);
    },
  });
  anna = await t.signIn('anna');
});
afterAll(async () => {
  await t?.close();
});

describe('the forecast of northern lights', () => {
  it('is asked for once for everyone, and sends nothing', async () => {
    const [first, second] = await Promise.all([
      t.ok('auroraForecast', {}, anna.session),
      t.ok('auroraForecast', {}, anna.session),
    ]);
    // What is long over is left out.
    expect(first.slots.map((s: { kp: number }) => s.kp)).toEqual([2.33, 4.67]);
    expect(second).toEqual(first);
    await t.ok('auroraForecast', {}, anna.session);
    expect(calls).toEqual([{ url: 'https://noaa.test/kp.json', body: undefined }]);
    expect((await t.call('auroraForecast', {})).status).toBeGreaterThanOrEqual(400);
  });

  it('reads only what is a forecast', () => {
    expect(parseKp('<html>')).toBeNull();
    expect(parseKp('{"error":"down"}')).toBeNull();
    expect(parseKp('[]')).toBeNull();
    expect(
      parseKp(JSON.stringify([{ time_tag: 'soon', kp: 3 }, null, { time_tag: tag(0), kp: 99 }])),
    ).toBeNull();
    expect(parseKp('[{"time_tag":"2026-12-29 18:00:00","kp":"3.00"}]')).toEqual({
      slots: [{ at: '2026-12-29T18:00:00.000Z', kp: 3 }],
    });
  });
});
