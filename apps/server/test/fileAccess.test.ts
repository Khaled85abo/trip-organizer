import {
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
} from '@aws-sdk/client-s3';
import { GridFSBucket, MongoClient } from 'mongodb';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleTrip, startTestServer, testPdf, type TestServer, type TestUser } from './harness';

/**
 * Stored files are reachable only through `fileUrls`' short-lived URLs
 * (docs/plans/security-review.md, S1). Parse's own file route must not serve
 * them, and clients never see the storage keys behind them.
 */
const STORAGE_KEYS = ['key', 'thumbKey', 'originalKey', 'playKey'];

const fileRoute = (t: TestServer, name: string) =>
  `${new URL(t.server.serverURL).origin}/parse/files/${t.appId}/${name}`;

describe('with files in MongoDB', () => {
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

  it('Parse’s file route serves nothing, signed in or not', async () => {
    // A file where Parse's default adapter would look for it.
    const client = await MongoClient.connect(t.databaseUri);
    await new Promise<void>((resolve, reject) => {
      const stream = new GridFSBucket(client.db()).openUploadStream('secret.txt');
      stream.once('finish', () => resolve());
      stream.once('error', reject);
      stream.end(Buffer.from('not for you'));
    });
    await client.close();

    for (const path of ['secret.txt', 'metadata/secret.txt']) {
      const anonymous = await fetch(fileRoute(t, path));
      expect(anonymous.status).toBe(404);
      expect(await anonymous.text()).not.toContain('not for you');
      const signedIn = await fetch(fileRoute(t, path), {
        headers: { 'X-Parse-Application-Id': t.appId, 'X-Parse-Session-Token': anna.session },
      });
      expect(signedIn.status).toBe(404);
    }
    // Parse also takes a doubled slash; the refusal must too (security-review-2.md, S48).
    const origin = new URL(t.server.serverURL).origin;
    for (const route of ['/parse//files', '/parse///files', '/PARSE//Files']) {
      const res = await fetch(`${origin}${route}/${t.appId}/secret.txt`, {
        headers: { 'X-Parse-Application-Id': t.appId, 'X-Parse-Session-Token': anna.session },
      });
      expect(res.status, route).toBe(404);
      expect(await res.json(), route).toEqual({ error: 'NOT_FOUND' });
    }
  });

  it('members read what a file is, never where it is stored', async () => {
    const photoId = (
      await t.ok(
        'addPhoto',
        { tripId, uploadId: await t.uploaded(anna.session, tripId, 'photo') },
        anna.session,
      )
    ).photoId;
    const { documentId } = await t.ok(
      'saveDocument',
      {
        tripId,
        memberId: annaRow,
        kind: 'ticket',
        title: 'Ferry ticket',
        uploadId: await t.uploaded(anna.session, tripId, 'document', testPdf()),
      },
      anna.session,
    );
    await t.ok(
      'setTripCover',
      { tripId, uploadId: await t.uploaded(owner.session, tripId, 'cover') },
      owner.session,
    );
    await t.ok(
      'saveMyCard',
      { tripId, photoUploadId: await t.uploaded(anna.session, tripId, 'avatar') },
      anna.session,
    );

    const reads = {
      photo: await t.api('GET', `/classes/Photo/${photoId}`, { session: anna.session }),
      document: await t.api('GET', `/classes/Document/${documentId}`, { session: anna.session }),
      trip: await t.api('GET', `/classes/Trip/${tripId}`, { session: anna.session }),
      member: await t.api('GET', `/classes/TripMember/${annaRow}`, { session: owner.session }),
      // An included trip is filtered like a direct read.
      included: await t.api('GET', `/classes/TripMember/${annaRow}?include=trip`, {
        session: anna.session,
      }),
    };
    for (const res of Object.values(reads)) {
      expect(res.status).toBe(200);
      const text = JSON.stringify(res.body);
      for (const field of STORAGE_KEYS) expect(text).not.toContain(`"${field}"`);
      expect(text).not.toContain(`trips/${tripId}/`);
    }
    // What the app shows: the size, the shape and the colour while it loads.
    expect(reads.photo.body.fileInfo).toMatchObject({ contentType: 'image/webp' });
    expect(reads.photo.body.fileInfo.width).toBeGreaterThan(0);
    expect(reads.document.body.fileInfo).toMatchObject({ contentType: 'application/pdf' });
    expect(reads.trip.body.coverInfo.dominant).toMatch(/^#[0-9a-f]{6}$/);
    expect(reads.member.body.avatarInfo.width).toBeGreaterThan(0);

    // The signed URLs still work for whoever may read the object.
    const urls = await t.ok('fileUrls', { className: 'Photo', ids: [photoId] }, anna.session);
    expect(urls.files[photoId]).toHaveLength(1);
  });
});

const MINIO = process.env.TEST_S3_ENDPOINT ?? 'http://localhost:9000';
const minioUp = await fetch(`${MINIO}/minio/health/live`, { signal: AbortSignal.timeout(1000) })
  .then((r) => r.ok)
  .catch(() => false);

// Runs where the development MinIO is up (`npm run infra:up`).
describe.skipIf(!minioUp)('with files in S3 (MinIO)', () => {
  const bucket = `security-test-${Date.now()}`;
  const s3 = new S3Client({
    endpoint: MINIO,
    region: 'eu-north-1',
    forcePathStyle: true,
    credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' },
  });
  let t: TestServer;
  let anna: TestUser;
  let tripId: string;

  beforeAll(async () => {
    t = await startTestServer({
      env: {
        S3_ENDPOINT: MINIO,
        S3_BUCKET: bucket,
        S3_ACCESS_KEY: 'minioadmin',
        S3_SECRET_KEY: 'minioadmin',
      },
    });
    anna = await t.signIn('anna');
    tripId = (await t.ok('createTrip', sampleTrip, anna.session)).tripId;
  });
  afterAll(async () => {
    await t?.close();
    const listed = await s3.send(new ListObjectsV2Command({ Bucket: bucket })).catch(() => null);
    const objects = (listed?.Contents ?? []).map((o) => ({ Key: o.Key! }));
    if (objects.length)
      await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects } }));
    await s3.send(new DeleteBucketCommand({ Bucket: bucket })).catch(() => undefined);
    s3.destroy();
  });

  it('a stored photo is not served by Parse’s file route, even with its key', async () => {
    const { photoId } = await t.ok(
      'addPhoto',
      { tripId, uploadId: await t.uploaded(anna.session, tripId, 'photo') },
      anna.session,
    );
    // Only the server knows the key; the master key reads it here.
    const photo = await t.api('GET', `/classes/Photo/${photoId}`, { master: true });
    const key = photo.body.file.key as string;
    expect(key).toMatch(new RegExp(`^trips/${tripId}/photo/`));

    for (const path of [key, `metadata/${key}`]) {
      const res = await fetch(fileRoute(t, path));
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type') ?? '').not.toContain('image');
    }
    // The signed URL is how a member gets it.
    const urls = await t.ok('fileUrls', { className: 'Photo', ids: [photoId] }, anna.session);
    const signed = await fetch(urls.files[photoId][0].url);
    expect(signed.status).toBe(200);
  });
});
