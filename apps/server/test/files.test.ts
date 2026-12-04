import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { claimUpload, purgeAbandonedUploads } from '../src/cloud/files/files';
import { mediaSigningSecret, signMediaUrl } from '../src/files/store';
import {
  expectForbidden,
  sampleTrip,
  startTestServer,
  testImage,
  type TestServer,
  type TestUser,
} from './harness';

/**
 * Uploads and private files (docs/06-architecture.md#files,
 * docs/08-privacy-and-security.md#web-hardening): who may upload what, that
 * the bytes decide the type, that images lose their EXIF and GPS, and that a
 * file URL is only ever handed to someone who can read the object.
 */
let t: TestServer;
let owner: TestUser;
let member: TestUser;
let stranger: TestUser;
let tripId: string;
let origin: string;

const jpegWithGps = () => testImage({ gps: true });

const upload = (
  bytes: Buffer,
  options: { purpose: string; session?: string; trip?: string; type?: string; name?: string },
) =>
  t.upload(options.session, options.trip ?? tripId, options.purpose, bytes, {
    ...(options.type ? { type: options.type } : {}),
    ...(options.name ? { name: options.name } : {}),
  });

/** Stands in for a Cloud function that claims an upload as the trip cover. */
async function setCover(uploadId: string) {
  const stored = await t.api('GET', `/classes/Upload/${uploadId}`, { master: true });
  await t.api('PUT', `/classes/Trip/${tripId}`, {
    master: true,
    body: { coverImage: stored.body.file },
  });
  return stored.body.file as { key: string; thumbKey: string };
}

beforeAll(async () => {
  t = await startTestServer();
  origin = new URL(t.server.serverURL).origin;
  [owner, member, stranger] = await Promise.all([
    t.signIn('olivia'),
    t.signIn('mika'),
    t.signIn('stranger'),
  ]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, member);
});
afterAll(async () => t?.close());

describe('uploading', () => {
  it('needs a session, and membership of the trip', async () => {
    const bytes = await jpegWithGps();
    expect((await upload(bytes, { purpose: 'photo' })).status).toBe(401);
    expect((await upload(bytes, { purpose: 'photo', session: 'r:not-a-session' })).status).toBe(
      401,
    );
    const outsider = await upload(bytes, { purpose: 'photo', session: stranger.session });
    expect(outsider).toEqual({ status: 403, body: { error: 'FORBIDDEN' } });
  });

  it('keeps organizer purposes for organizers', async () => {
    const bytes = await jpegWithGps();
    expect((await upload(bytes, { purpose: 'cover', session: member.session })).status).toBe(403);
    expect((await upload(bytes, { purpose: 'cover', session: owner.session })).status).toBe(201);
  });

  it('decides the type from the bytes, not the name or the declared type', async () => {
    const fake = await upload(Buffer.from('<script>alert(1)</script>'), {
      purpose: 'photo',
      session: member.session,
      name: 'holiday.jpg',
    });
    expect(fake).toEqual({ status: 415, body: { error: 'UNSUPPORTED_TYPE' } });

    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
    const pdfAsPhoto = await upload(pdf, {
      purpose: 'photo',
      session: member.session,
      type: 'application/pdf',
    });
    expect(pdfAsPhoto.status).toBe(415);
    const ticket = await upload(pdf, {
      purpose: 'document',
      session: member.session,
      type: 'application/pdf',
      name: 'Färjebiljett.pdf',
    });
    expect(ticket.status).toBe(201);
    expect(ticket.body.file).toMatchObject({
      contentType: 'application/pdf',
      name: 'Färjebiljett.pdf',
    });
  });

  it('refuses files over the limit for their purpose', async () => {
    const big = Buffer.alloc(11 * 1024 * 1024, 1);
    const res = await upload(big, { purpose: 'avatar', session: member.session });
    expect(res).toEqual({ status: 413, body: { error: 'TOO_LARGE' } });
  });

  it('re-encodes images: no EXIF, no GPS, a thumbnail and the dominant colour', async () => {
    const res = await upload(await jpegWithGps(), { purpose: 'cover', session: owner.session });
    expect(res.status).toBe(201);
    expect(res.body.file).toMatchObject({ contentType: 'image/webp', width: 64, height: 48 });
    expect(res.body.file.dominant).toMatch(/^#[0-9a-f]{6}$/);
    expect(res.body.file.key).toBeUndefined();

    const file = await setCover(res.body.uploadId);
    for (const key of [file.key, file.thumbKey]) {
      const stored = await t.server.files.get(key);
      const bytes = Buffer.from(await new Response(stored!.body as never).arrayBuffer());
      const meta = await sharp(bytes).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(bytes.includes(Buffer.from('Test Camera'))).toBe(false);
    }
  });

  it('keeps upload records out of reach of the REST API', async () => {
    expectForbidden(await t.api('GET', '/classes/Upload', { session: owner.session }));
  });

  it('answers the web app’s CORS preflight, and only for known origins', async () => {
    const ok = await fetch(`${origin}/uploads`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST' },
    });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
    const evil = await fetch(`${origin}/uploads`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
    });
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('claiming an upload', () => {
  it('only works for the uploader, on that trip, for an allowed purpose, once', async () => {
    const res = await upload(await jpegWithGps(), { purpose: 'photo', session: member.session });
    const Parse = t.server.parse;
    const user = (id: string) => Parse.User.createWithoutData(id) as never;
    const base = { uploadId: res.body.uploadId, tripId, purposes: ['photo'] as const };

    await expect(claimUpload(Parse, { ...base, user: user(owner.id) })).rejects.toThrow();
    await expect(
      claimUpload(Parse, { ...base, user: user(member.id), purposes: ['avatar'] }),
    ).rejects.toThrow();
    await expect(
      claimUpload(Parse, { ...base, user: user(member.id), tripId: 'otherTrip123' }),
    ).rejects.toThrow();
    const file = await claimUpload(Parse, { ...base, user: user(member.id) });
    expect(file.key).toMatch(new RegExp(`^trips/${tripId}/photo/`));
    await expect(claimUpload(Parse, { ...base, user: user(member.id) })).rejects.toThrow();
  });
});

describe('file URLs', () => {
  let coverKey: string;

  beforeAll(async () => {
    const res = await upload(await jpegWithGps(), { purpose: 'cover', session: owner.session });
    coverKey = (await setCover(res.body.uploadId)).key;
  });

  it('are signed for members who can read the object', async () => {
    const res = await t.ok(
      'fileUrls',
      { className: 'Trip', ids: [tripId], variant: 'full' },
      member.session,
    );
    const [file] = res.files[tripId];
    expect(file).toMatchObject({ contentType: 'image/webp', width: 64 });
    const image = await fetch(file.url);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/webp');
    expect(image.headers.get('cache-control')).toMatch(/^private, max-age=\d+/);
    expect(new Date(res.expiresAt).getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
  });

  it('are never handed to someone who cannot read the object', async () => {
    const res = await t.ok('fileUrls', { className: 'Trip', ids: [tripId] }, stranger.session);
    expect(res.files).toEqual({});
    const anonymous = await t.call('fileUrls', { className: 'Trip', ids: [tripId] });
    expect(anonymous.status).toBe(400);
  });

  it('only exist for classes that carry files', async () => {
    const res = await t.call(
      'fileUrls',
      { className: 'TravelProfile', ids: [tripId] },
      member.session,
    );
    expect(res.code).toBe(119);
  });

  it('stop working when tampered with or expired', async () => {
    const secret = mediaSigningSecret(t.config);
    const base = origin;
    const valid = signMediaUrl(base, secret, coverKey, {
      expiresAt: new Date(Date.now() + 60_000),
    });
    expect((await fetch(valid)).status).toBe(200);

    const otherKey = new URL(valid);
    otherKey.pathname = otherKey.pathname.replace(/\.webp$/, '-thumb.webp');
    expect((await fetch(otherKey)).status).toBe(403);

    const longer = new URL(valid);
    longer.searchParams.set('exp', String(Number(longer.searchParams.get('exp')) + 3600));
    expect((await fetch(longer)).status).toBe(403);

    const expired = signMediaUrl(base, secret, coverKey, {
      expiresAt: new Date(Date.now() - 1000),
    });
    const res = await fetch(expired);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'EXPIRED' });
  });

  it('can ask the browser to download under the original name', async () => {
    const pdf = Buffer.from('%PDF-1.7\n%%EOF\n');
    const res = await upload(pdf, {
      purpose: 'document',
      session: owner.session,
      type: 'application/pdf',
      name: 'Biljett åäö.pdf',
    });
    const stored = await t.api('GET', `/classes/Upload/${res.body.uploadId}`, { master: true });
    const url = signMediaUrl(origin, mediaSigningSecret(t.config), stored.body.file.key, {
      expiresAt: new Date(Date.now() + 60_000),
      download: 'Biljett åäö.pdf',
    });
    const file = await fetch(url);
    expect(file.headers.get('content-disposition')).toBe(
      `attachment; filename="Biljett ___.pdf"; filename*=UTF-8''Biljett%20%C3%A5%C3%A4%C3%B6.pdf`,
    );
  });
});

describe('abandoned uploads', () => {
  it('are deleted with their files after a day', async () => {
    const res = await upload(await jpegWithGps(), { purpose: 'photo', session: member.session });
    const stored = await t.api('GET', `/classes/Upload/${res.body.uploadId}`, { master: true });
    const tomorrow = new Date(Date.now() + 25 * 3600_000);
    const purged = await purgeAbandonedUploads(t.server.parse, t.deps, tomorrow);
    expect(purged).toBeGreaterThanOrEqual(1);
    expect(await t.server.files.get(stored.body.file.key)).toBeNull();
    const gone = await t.api('GET', `/classes/Upload/${res.body.uploadId}`, { master: true });
    expect(gone.status).toBe(404);
  });
});
