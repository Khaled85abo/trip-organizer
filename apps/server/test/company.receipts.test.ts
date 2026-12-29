import type { StoredFile } from '@trip-organizer/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { purgeReceipts } from '../src/cloud/company/receipts';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  where,
  type TestServer,
  type TestUser,
} from './harness';

/** Receipts the organizers pay back (docs/plans/in-good-company.md, section 7). */
let t: TestServer;
let olivia: TestUser; // owner
let carl: TestUser; // co-organizer
let gustav: TestUser; // group guide
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let annaRow: string;

const send = async (user: TestUser, extra: Record<string, unknown> = {}) =>
  t.ok<{ receiptId: string; number: number }>(
    'saveReceipt',
    {
      tripId,
      uploadId: await t.uploaded(user.session, tripId, 'document'),
      amount: 149.5,
      currency: 'SEK',
      what: 'Lunch',
      day: '2027-06-11',
      ...extra,
    },
    user.session,
  );
const decide = (user: TestUser, receiptIds: string[], decision: string, reason?: string) =>
  t.call(
    'decideReceipts',
    { tripId, receiptIds, decision, ...(reason ? { reason } : {}) },
    user.session,
  );
const seen = (user: TestUser, id: string) =>
  t.api('GET', `/classes/Receipt/${id}`, { session: user.session });
const row = async (id: string) =>
  (await t.api('GET', `/classes/Receipt/${id}`, { master: true })).body;
const bell = async (user: TestUser) =>
  (
    await t.api('GET', `/classes/Notification${where({ kind: 'receipt_decided' })}`, {
      session: user.session,
    })
  ).body.results as { payload: Record<string, unknown>; push?: unknown }[];

beforeAll(async () => {
  t = await startTestServer();
  [olivia, carl, gustav, anna, ben] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('carl'),
    t.signIn('gustav'),
    t.signIn('anna'),
    t.signIn('ben'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, olivia.session)).tripId;
  await t.join(tripId, olivia, gustav, 'helper');
  annaRow = await t.join(tripId, olivia, anna);
  await t.join(tripId, olivia, ben);
});
afterAll(() => t.close());

describe('receipts', () => {
  it('are off until an organizer turns them on', async () => {
    const uploadId = await t.uploaded(anna.session, tripId, 'document');
    const early = await t.call(
      'saveReceipt',
      { tripId, uploadId, amount: 10, currency: 'SEK', what: 'Tea', day: '2027-06-11' },
      anna.session,
    );
    expect(early.error).toBe('RECEIPTS_OFF');
    const rules = { currency: 'SEK', note: 'Meals up to 150 kr' };
    const byMember = await t.call('saveReceiptRules', { tripId, rules }, anna.session);
    expect(byMember.code).toBe(119);
    await t.ok('saveReceiptRules', { tripId, rules }, olivia.session);
    const trip = await t.api('GET', `/classes/Trip/${tripId}`, { session: anna.session });
    expect(trip.body.receipts).toEqual(rules);
  });

  it('are seen by their member and the organizers, and nobody learns where the picture is', async () => {
    const { receiptId, number } = await send(anna, { note: 'By the harbour' });
    expect(number).toBe(1);
    const mine = await seen(anna, receiptId);
    expect(mine.body).toMatchObject({ amount: 149.5, currency: 'SEK', status: 'sent' });
    expect(mine.body.file).toBeUndefined();
    expect(mine.body.fileInfo).toMatchObject({ contentType: 'image/webp' });
    expect((await seen(olivia, receiptId)).status).toBe(200);
    expectForbidden(await seen(ben, receiptId));
    // A group guide helps on the way; the money is not theirs to see.
    expectForbidden(await seen(gustav, receiptId));
    const urls = (user: TestUser) =>
      t.ok('fileUrls', { className: 'Receipt', ids: [receiptId], variant: 'full' }, user.session);
    expect((await urls(olivia)).files[receiptId]).toHaveLength(1);
    expect((await urls(ben)).files[receiptId]).toBeUndefined();
  });

  it('can be changed and taken back until they are decided', async () => {
    const { receiptId, number } = await send(anna);
    const change = {
      tripId,
      receiptId,
      amount: 99,
      currency: 'EUR',
      what: 'Taxi',
      day: '2027-06-12',
    };
    expect((await t.call('saveReceipt', change, ben.session)).code).toBe(119);
    const before = (await row(receiptId)).file as StoredFile;
    await t.ok('saveReceipt', change, anna.session);
    expect(await row(receiptId)).toMatchObject({ amount: 99, currency: 'EUR', number });
    expect(await t.server.files.stat(before.key)).not.toBeNull();
    // A better photo: the first one goes.
    const uploadId = await t.uploaded(anna.session, tripId, 'document');
    await t.ok('saveReceipt', { ...change, uploadId }, anna.session);
    expect(await t.server.files.stat(before.key)).toBeNull();

    const key = ((await row(receiptId)).file as StoredFile).key;
    expect((await t.call('deleteReceipt', { receiptId }, olivia.session)).code).toBe(119);
    await t.ok('deleteReceipt', { receiptId }, anna.session);
    expect(await t.server.files.stat(key)).toBeNull();
  });

  it('are decided by organizers, one step at a time, and the member hears it once', async () => {
    const a = await send(anna, { what: 'Bus' });
    const b = await send(anna, { what: 'Ferry' });
    const ids = [a.receiptId, b.receiptId];
    expect((await decide(gustav, ids, 'approve')).code).toBe(119);
    expect((await decide(olivia, ids, 'pay')).error).toBe('RECEIPT_DECIDED');
    expect((await decide(olivia, ids, 'approve')).status).toBe(200);
    const heard = await bell(anna);
    expect(heard).toHaveLength(1);
    expect(heard[0]!.payload).toMatchObject({ status: 'approved', more: 1 });

    const changed = await t.call(
      'saveReceipt',
      { tripId, receiptId: ids[0], amount: 999, currency: 'SEK', what: 'Bus', day: '2027-06-11' },
      anna.session,
    );
    expect(changed.error).toBe('RECEIPT_DECIDED');
    expect((await t.call('deleteReceipt', { receiptId: ids[0] }, anna.session)).error).toBe(
      'RECEIPT_DECIDED',
    );

    await decide(olivia, ids, 'pay');
    expect((await row(ids[0]!)).status).toBe('paid');
    // A slip of the finger: back without another line in the bell.
    await decide(olivia, [ids[1]!], 'undo');
    expect((await row(ids[1]!)).status).toBe('approved');
    expect(await bell(anna)).toHaveLength(2);
  });

  it('are declined with a reason', async () => {
    const { receiptId } = await send(ben, { what: 'Wine' });
    expect((await decide(olivia, [receiptId], 'decline')).code).toBe(142);
    await decide(olivia, [receiptId], 'decline', 'Drinks are your own');
    expect((await seen(ben, receiptId)).body).toMatchObject({
      status: 'declined',
      reason: 'Drinks are your own',
    });
    await decide(olivia, [receiptId], 'approve');
    expect((await row(receiptId)).reason).toBeUndefined();
  });

  it('of an organizer are decided by another one, where there is one', async () => {
    const alone = await send(olivia);
    expect((await decide(olivia, [alone.receiptId], 'approve')).status).toBe(200);
    expect(await bell(olivia)).toHaveLength(0);
    await t.join(tripId, olivia, carl, 'co_organizer');
    const { receiptId } = await send(olivia);
    expect((await decide(olivia, [receiptId], 'approve')).error).toBe('OWN_RECEIPT');
    expect((await decide(carl, [receiptId], 'approve')).status).toBe(200);
    expect(await bell(olivia)).toHaveLength(1);
  });

  it('come to finance in one file, the approved ones and their pictures', async () => {
    expect((await t.call('receiptsFileLink', { tripId }, anna.session)).code).toBe(119);
    const { path } = await t.ok<{ path: string }>('receiptsFileLink', { tripId }, carl.session);
    const origin = new URL(t.server.serverURL).origin;
    // The link is for this file alone, not for the photos.
    const other = await fetch(`${origin}${path.replace('/receipts/', '/trip-media/')}`);
    expect(other.status).toBe(403);
    const res = await fetch(`${origin}${path}&lang=sv`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const zip = Buffer.from(await res.arrayBuffer()).toString('utf8');
    expect(zip).toContain('Kvitton.csv');
    expect(zip).toContain('Nummer,Medlem,Vad det gäller');
    expect(zip).toContain('Bus,2027-06-11,149.5,SEK,Återbetalt');
    expect(zip).toMatch(/004 [^/]*149\.5 SEK\.jpg|003 [^/]*149\.5 SEK\.jpg/);
    // Anna's first one waits for an answer: not finance's yet.
    expect(zip).not.toContain('By the harbour');
  });

  it('are gone with the member who leaves', async () => {
    const uri = (
      (
        await t.api('GET', `/classes/Receipt${where({ note: 'By the harbour' })}`, {
          master: true,
        })
      ).body.results as { file: StoredFile }[]
    )[0]!.file.key;
    await t.ok('removeMember', { tripId, memberId: annaRow }, olivia.session);
    const left = await t.api(
      'GET',
      `/classes/Receipt${where({ tripMember: { __type: 'Pointer', className: 'TripMember', objectId: annaRow } })}`,
      { master: true },
    );
    expect(left.body.results).toEqual([]);
    expect(await t.server.files.stat(uri)).toBeNull();
  });

  it('are deleted ninety days after the trip is archived', async () => {
    const { receiptId } = await send(ben);
    const key = ((await row(receiptId)).file as StoredFile).key;
    await t.ok('setTripArchived', { tripId, archived: true }, olivia.session);
    // Still decided on, though nothing more is sent.
    expect((await decide(olivia, [receiptId], 'approve')).status).toBe(200);
    const day = 24 * 3600_000;
    expect(await purgeReceipts(t.server.parse, t.deps, new Date(Date.now() + 89 * day))).toBe(0);
    const gone = await purgeReceipts(t.server.parse, t.deps, new Date(Date.now() + 91 * day));
    expect(gone).toBeGreaterThan(0);
    expect((await t.api('GET', `/classes/Receipt/${receiptId}`, { master: true })).status).toBe(
      404,
    );
    expect(await t.server.files.stat(key)).toBeNull();
  });
});
