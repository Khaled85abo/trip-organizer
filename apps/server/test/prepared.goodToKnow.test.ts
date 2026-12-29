import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { GoodToKnow } from '@trip-organizer/shared';
import { parseRates } from '../src/cloud/prepared/rates';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/** Good to know (docs/plans/well-prepared.md, section 3). */
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope><Cube><Cube time='2026-12-29'>
<Cube currency='USD' rate='1.0662'/><Cube currency='SEK' rate='11.2030'/><Cube currency='XXX' rate='N/A'/>
</Cube></Cube></gesmes:Envelope>`;

let t: TestServer;
let owner: TestUser;
let anna: TestUser;
let stranger: TestUser;
let tripId: string;
const calls: string[] = [];
let bankAnswers = true;

beforeAll(async () => {
  t = await startTestServer({
    env: { HOLIDAYS_URL: 'https://holidays.test/api/v3', RATES_URL: 'https://bank.test/rates.xml' },
    fetch: async (input) => {
      const url = String(input);
      calls.push(url);
      if (url === 'https://bank.test/rates.xml')
        return bankAnswers ? new Response(xml) : new Response('', { status: 503 });
      return Response.json([
        { date: '2027-06-19', localName: 'Midsommardagen', name: 'Midsummer Day', global: true },
        { date: '2027-12-25', localName: 'Juldagen', name: 'Christmas Day', global: true },
      ]);
    },
  });
  [owner, anna, stranger] = (await Promise.all(
    ['olivia', 'anna', 'sten'].map((n) => t.signIn(n)),
  )) as [TestUser, TestUser, TestUser];
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
});
afterAll(async () => {
  await t?.close();
});

const read = async (user: TestUser) =>
  (await t.ok('goodToKnow', { tripId }, user.session)) as GoodToKnow;

describe('good to know', () => {
  it('reads the bank’s rates and nothing else', () => {
    expect(parseRates(xml)).toEqual({
      date: '2026-12-29',
      perEuro: { EUR: 1, USD: 1.0662, SEK: 11.203 },
    });
    expect(parseRates('<html>Busy</html>')).toBeNull();
  });

  it('gives members the holidays of the trip’s days and the rates, asking once', async () => {
    const first = await Promise.all([read(anna), read(owner)]);
    expect(first[0]).toEqual({
      notes: null,
      holidays: [{ date: '2027-06-19', localName: 'Midsommardagen', name: 'Midsummer Day' }],
      rates: { date: '2026-12-29', perEuro: { EUR: 1, USD: 1.0662, SEK: 11.203 } },
    });
    await read(anna);
    expect(calls.filter((c) => c.includes('bank.test'))).toHaveLength(1);
    // Neither the trip nor its people are in what was sent.
    expect(calls.join(' ')).not.toContain(tripId);
    expect((await t.call('goodToKnow', { tripId }, stranger.session)).code).toBe(101);
  });

  it('keeps old rates when the bank does not answer', async () => {
    const row = await new t.server.parse.Query('RateCache').first({ useMasterKey: true });
    row!.set('fetchedAt', new Date(Date.now() - 13 * 3_600_000));
    await row!.save(null, { useMasterKey: true });
    bankAnswers = false;
    expect((await read(anna)).rates?.date).toBe('2026-12-29');
    const asked = calls.filter((c) => c.includes('bank.test')).length;
    // And does not ask again with every page opened.
    await read(anna);
    expect(calls.filter((c) => c.includes('bank.test'))).toHaveLength(asked);
  });

  it('lets organizers write their own notes', async () => {
    await t.ok('saveGoodToKnow', { tripId, notes: '  Bring good shoes.  ' }, owner.session);
    expect((await read(anna)).notes).toBe('Bring good shoes.');
    expect((await t.call('saveGoodToKnow', { tripId, notes: 'x' }, anna.session)).code).toBe(119);
    await t.ok('saveGoodToKnow', { tripId, notes: '' }, owner.session);
    expect((await read(anna)).notes).toBeNull();
  });
});
