import { spawnSync } from 'node:child_process';
import http from 'node:http';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createGate } from '../src/files/gate';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Uploads cannot add up to the server's memory or temporary space: photos are
 * decoded a few at a time, one person has at most two uploads in flight, an
 * abandoned upload frees what it held, and videos reserve their temporary
 * space first (docs/plans/security-review-2.md, S25 and S26).
 */
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('the gate', () => {
  it('runs at most maxJobs, within the capacity, in order', async () => {
    const gate = createGate({ maxJobs: 2, capacity: 10 });
    const order: string[] = [];
    const job = (name: string, ms: number) => async () => {
      order.push(`start ${name}`);
      await sleep(ms);
      order.push(`end ${name}`);
    };
    await Promise.all([
      gate.run(6, job('a', 30)),
      gate.run(6, job('b', 10)), // does not fit beside a
      gate.run(1, job('c', 10)), // waits behind b, in order
    ]);
    expect(order.slice(0, 3)).toEqual(['start a', 'end a', 'start b']);
    expect(order.indexOf('start c')).toBeGreaterThan(order.indexOf('start b'));
    expect(gate.stats).toEqual({ running: 0, used: 0, waiting: 0 });
  });

  it('runs a job larger than the capacity on its own', async () => {
    const gate = createGate({ maxJobs: 2, capacity: 10 });
    expect(await gate.run(100, async () => 'done')).toBe('done');
  });

  it('refuses instead of waiting with tryRun, and frees its place after a failure', async () => {
    const gate = createGate({ maxJobs: 1, capacity: 10 });
    const held = gate.run(5, () => sleep(30));
    expect(await gate.tryRun(5, async () => 'ran')).toBeUndefined();
    await held;
    await expect(gate.run(5, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await gate.tryRun(5, async () => 'ran')).toBe('ran');
  });
});

describe('uploads in flight', () => {
  let t: TestServer;
  let owner: TestUser;
  let tripId: string;
  let tmp: string;

  beforeAll(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'upload-limits-'));
    t = await startTestServer({ env: { UPLOAD_TMP_DIR: tmp } });
    owner = await t.signIn('olivia');
    tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  });
  afterAll(async () => {
    await t?.close();
    await rm(tmp, { recursive: true, force: true });
  });

  /** An upload whose body never finishes arriving: it stays in flight until destroyed. */
  function hold(purpose: string, declaredBytes = 5 * 1024 * 1024) {
    const boundary = 'held-upload';
    const req = http.request({
      host: '127.0.0.1',
      port: t.server.port,
      method: 'POST',
      path: `/uploads?tripId=${tripId}&purpose=${purpose}`,
      headers: {
        'X-Parse-Application-Id': t.appId,
        'X-Parse-Session-Token': owner.session,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': String(declaredBytes),
      },
    });
    req.on('error', () => undefined);
    req.write(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.mp4"\r\n` +
        `Content-Type: application/octet-stream\r\n\r\n`,
    );
    req.write(Buffer.alloc(64 * 1024));
    return req;
  }

  it('takes two at a time from one person, and frees the places of abandoned ones', async () => {
    const held = [hold('photo'), hold('photo')];
    await sleep(300);
    expect((await t.upload(owner.session, tripId, 'photo')).status).toBe(429);
    for (const req of held) req.destroy();
    await sleep(300);
    expect((await t.upload(owner.session, tripId, 'photo')).status).toBe(201);
  });

  it('takes only two when several arrive at the same moment', async () => {
    const statuses: (number | undefined)[] = [];
    const held = Array.from({ length: 6 }, () => hold('photo'));
    for (const req of held) {
      req.on('response', (res) => {
        statuses.push(res.statusCode);
        res.resume();
      });
    }
    await sleep(500);
    for (const req of held) req.destroy();
    // The two that were taken are still waiting for the rest of their file.
    expect(statuses).toEqual([429, 429, 429, 429]);
    await sleep(300);
    expect((await t.upload(owner.session, tripId, 'photo')).status).toBe(201);
  });

  it.skipIf(!hasFfmpeg)('removes an abandoned video’s temporary files', async () => {
    const req = hold('video');
    await sleep(300);
    const during = (await readdir(tmp)).filter((n) => n.startsWith('trip-upload-'));
    expect(during).toHaveLength(1);
    req.destroy();
    await sleep(300);
    expect((await readdir(tmp)).filter((n) => n.startsWith('trip-upload-'))).toEqual([]);
  });
});

describe('temporary space for videos', () => {
  let t: TestServer;
  let owner: TestUser;
  let anna: TestUser;
  let tripId: string;
  let tmp: string;

  beforeAll(async () => {
    tmp = await mkdtemp(join(tmpdir(), 'upload-budget-'));
    // Room for one 5 MB video at a time (twice its size, plus a margin).
    t = await startTestServer({ env: { UPLOAD_TMP_DIR: tmp, UPLOAD_TMP_BUDGET_MB: '12' } });
    [owner, anna] = await Promise.all([t.signIn('olivia'), t.signIn('anna')]);
    tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    await t.join(tripId, owner, anna);
  });
  afterAll(async () => {
    await t?.close();
    await rm(tmp, { recursive: true, force: true });
  });

  it.skipIf(!hasFfmpeg)('refuses a video that would not fit beside the ones arriving', async () => {
    const held = (() => {
      const boundary = 'b';
      const req = http.request({
        host: '127.0.0.1',
        port: t.server.port,
        method: 'POST',
        path: `/uploads?tripId=${tripId}&purpose=video`,
        headers: {
          'X-Parse-Application-Id': t.appId,
          'X-Parse-Session-Token': owner.session,
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': String(5 * 1024 * 1024),
        },
      });
      req.on('error', () => undefined);
      req.write(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.mp4"\r\n\r\n`,
      );
      return req;
    })();
    await sleep(300);
    const res = await t.upload(anna.session, tripId, 'video', Buffer.alloc(5 * 1024 * 1024), {
      type: 'video/mp4',
      name: 'b.mp4',
    });
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('RATE_LIMITED');
    held.destroy();
  });

  it('refuses a video larger than the whole budget', async () => {
    const res = await t.upload(owner.session, tripId, 'video', Buffer.alloc(7 * 1024 * 1024), {
      type: 'video/mp4',
      name: 'big.mp4',
    });
    expect([413, 503]).toContain(res.status);
  });
});

describe('claims and the daily budget (security-review-2.md, S50)', () => {
  let t: TestServer;
  let owner: TestUser;
  let tripId: string;

  beforeAll(async () => {
    t = await startTestServer({ env: { UPLOAD_DAILY_MB: '1' } });
    owner = await t.signIn('olivia');
    tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  });
  afterAll(async () => t?.close());

  it('lets only one of two claims at once take an upload', async () => {
    const uploadId = await t.uploaded(owner.session, tripId, 'photo');
    const results = await Promise.all(
      [1, 2].map(() => t.call('addPhoto', { tripId, uploadId }, owner.session)),
    );
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it('refuses more than a day’s budget from one person', async () => {
    const res = await t.upload(owner.session, tripId, 'photo', Buffer.alloc(1100 * 1024));
    expect(res.status).toBe(429);
    expect(res.body.error).toBe('RATE_LIMITED');
  });
});
