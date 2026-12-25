import { type DeleteObjectsCommand, S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deleteStoredFiles, retryFileDeletions } from '../src/cloud/files/files';
import { s3Store } from '../src/files/store';
import { ptr, sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Deleted rows take their files with them, however many: S3 takes 1000 keys
 * per request, failures are queued and tried again, and removing a member
 * reaches every row of theirs (docs/plans/security-review-2.md, S32).
 */
describe('S3 deletes', () => {
  it('go in batches of 1000 and report the keys that failed', async () => {
    const sent: string[][] = [];
    const send = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (command) => {
      const keys = (command as DeleteObjectsCommand).input.Delete!.Objects!.map((o) => o.Key!);
      sent.push(keys);
      // The second batch fails for one key; the third fails whole.
      if (sent.length === 2) return { Errors: [{ Key: keys[0], Code: 'AccessDenied' }] };
      if (sent.length === 3) throw new Error('connection reset');
      return {};
    });
    try {
      const store = s3Store({
        S3_ENDPOINT: 'http://s3.test',
        S3_BUCKET: 'b',
        S3_REGION: 'us-east-1',
        S3_ACCESS_KEY: 'k',
        S3_SECRET_KEY: 's',
      });
      const keys = Array.from({ length: 2500 }, (_, i) => `trips/t/photo/${i}.webp`);
      const failed = await store.delete(keys);
      expect(sent.map((batch) => batch.length)).toEqual([1000, 1000, 500]);
      expect(failed).toEqual([keys[1000], ...keys.slice(2000)]);
    } finally {
      send.mockRestore();
    }
  });
});

describe('with a server', () => {
  let t: TestServer;
  let owner: TestUser;
  let anna: TestUser;
  let tripId: string;
  let annaRow: string;

  beforeAll(async () => {
    t = await startTestServer();
    [owner, anna] = await Promise.all([t.signIn('olivia'), t.signIn('anna')]);
    tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    annaRow = await t.join(tripId, owner, anna);
  });
  afterAll(async () => t?.close());

  const queued = async () =>
    (await t.api('GET', '/classes/FileDeletion?limit=1000', { master: true })).body.results as {
      key: string;
      attempts: number;
    }[];

  it('queues what storage did not delete, and tries again until it goes', async () => {
    const store = t.server.files;
    const real = store.delete.bind(store);
    store.delete = async (keys) => keys.filter((k) => k.endsWith('stuck.webp'));
    try {
      await deleteStoredFiles(t.deps, [
        { key: `trips/${tripId}/photo/ok.webp`, contentType: 'image/webp', size: 1 },
        { key: `trips/${tripId}/photo/stuck.webp`, contentType: 'image/webp', size: 1 },
      ]);
      expect((await queued()).map((r) => r.key)).toEqual([`trips/${tripId}/photo/stuck.webp`]);

      // Not due yet: nothing happens.
      expect(await retryFileDeletions(t.server.parse, t.deps, new Date())).toBe(0);
      // Due, still failing: tried again later.
      const later = new Date(Date.now() + 3 * 3600_000);
      await retryFileDeletions(t.server.parse, t.deps, later);
      expect((await queued())[0]!.attempts).toBe(1);
    } finally {
      store.delete = real;
    }
    // Storage works again: the row goes.
    await retryFileDeletions(t.server.parse, t.deps, new Date(Date.now() + 30 * 24 * 3600_000));
    expect(await queued()).toEqual([]);
  });

  it('removes every photo of a member, and every file, past the first thousand', async () => {
    const Parse = t.server.parse;
    const trip = Parse.Object.extend('Trip').createWithoutData(tripId);
    const uploader = Parse.Object.extend('TripMember').createWithoutData(annaRow);
    const photos = Array.from({ length: 1005 }, (_, i) => {
      const photo = new Parse.Object('Photo');
      const base = `trips/${tripId}/photo/many-${i}`;
      photo.set({
        trip,
        uploader,
        file: {
          key: `${base}.webp`,
          thumbKey: `${base}-thumb.webp`,
          originalKey: `${base}-original.jpg`,
          contentType: 'image/webp',
          size: 1,
        },
      });
      return photo;
    });
    await Parse.Object.saveAll(photos, { useMasterKey: true, batchSize: 100 });

    const store = t.server.files;
    const real = store.delete.bind(store);
    const deleted: string[] = [];
    store.delete = async (keys) => {
      deleted.push(...keys);
      return [];
    };
    try {
      await t.ok('removeMember', { tripId, memberId: annaRow }, owner.session);
    } finally {
      store.delete = real;
    }
    const left = await t.api(
      'GET',
      `/classes/Photo?count=1&limit=0&where=${encodeURIComponent(JSON.stringify({ uploader: ptr('TripMember', annaRow) }))}`,
      { master: true },
    );
    expect(left.body.count).toBe(0);
    expect(deleted.filter((k) => k.includes('/many-'))).toHaveLength(3 * 1005);
  }, 60_000);
});
