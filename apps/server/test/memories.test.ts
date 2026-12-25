import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MongoClient } from 'mongodb';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exifTakenAt, toIso } from '../src/files/exif';
import { transcodeVideos, verifyMedia } from '../src/worker/mediaJobs';
import type { JobContext } from '../src/worker/jobs';
import { sampleTrip, startTestServer, type TestServer, type TestUser } from './harness';

/**
 * Photos and videos kept for decades (docs/04-features.md#photos-and-videos):
 * full-quality originals without location data, videos stripped and made
 * playable, "Download all" as a ZIP, and the worker's integrity check.
 */
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const hasUnzip = spawnSync('unzip', ['-v']).status === 0;

let t: TestServer;
let mongo: MongoClient;
let jobs: JobContext;
let owner: TestUser;
let anna: TestUser;
let ben: TestUser;
let tripId: string;
let dir: string;

const origin = () => new URL(t.server.serverURL).origin;
const fileUrl = async (session: string, id: string, variant: string, download = false) =>
  (await t.ok('fileUrls', { className: 'Photo', ids: [id], variant, download }, session)).files[
    id
  ]?.[0] as { url: string; contentType: string; size: number } | undefined;
const bytesOf = async (url: string) => Buffer.from(await (await fetch(url)).arrayBuffer());
/** The stored row, storage keys included: only the server reads those (`file` is protected). */
const photoRow = async (id: string) =>
  (await t.api('GET', `/classes/Photo/${id}`, { master: true })).body;

/** A test clip: `seconds` long, H.264 or MPEG-4 part 2, with a location and a date in its metadata. */
function clip(name: string, seconds: number, codec: 'libx264' | 'mpeg4') {
  const path = join(dir, name);
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    `testsrc=duration=${seconds}:size=320x240:rate=15`,
    '-f',
    'lavfi',
    '-i',
    `sine=frequency=440:duration=${seconds}`,
    '-metadata',
    'location=+59.3293+018.0686/',
    '-metadata',
    'creation_time=2026-12-07T10:00:00Z',
    '-c:v',
    codec,
    '-c:a',
    'aac',
    '-shortest',
    path,
  ]);
  return readFileSync(path);
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'memories-test-'));
  // Three seconds at most, so the length check is quick to test.
  t = await startTestServer({ env: { VIDEO_MAX_MINUTES: '0.05' } });
  mongo = new MongoClient(t.databaseUri);
  await mongo.connect();
  jobs = { Parse: t.server.parse, db: mongo.db(), deps: t.deps };
  [owner, anna, ben] = await Promise.all([t.signIn('olivia'), t.signIn('anna'), t.signIn('ben')]);
  tripId = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
  await t.join(tripId, owner, anna);
  await t.join(tripId, owner, ben);
});
afterAll(async () => {
  await mongo?.close();
  await t?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('EXIF dates', () => {
  it('reads the capture time with its offset, and nothing silly', () => {
    expect(toIso('2026:12:07 14:03:22', '+01:00')).toBe('2026-12-07T13:03:22.000Z');
    expect(toIso('2026:12:07 14:03:22')).toBe('2026-12-07T14:03:22.000Z');
    expect(toIso('0000:00:00 00:00:00')).toBeUndefined();
    expect(exifTakenAt(Buffer.from('not exif at all'))).toBeUndefined();
  });
});

describe('photo originals', () => {
  let photoId: string;

  it('keep full resolution and the date, without EXIF or GPS', async () => {
    const withExif = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#4a8fe0' },
    })
      .jpeg()
      .withExif({
        IFD0: { Make: 'TestCam' },
        IFD2: { DateTimeOriginal: '2026:12:07 14:03:22', OffsetTimeOriginal: '+01:00' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '59/1 19/1 45/1' },
      })
      .toBuffer();
    const uploadId = await t.uploaded(anna.session, tripId, 'photo', withExif);
    photoId = (await t.ok('addPhoto', { tripId, uploadId }, anna.session)).photoId;

    const row = await photoRow(photoId);
    expect(row.mediaType).toBe('photo');
    expect(row.takenAt.iso).toBe('2026-12-07T13:03:22.000Z');
    expect(row.file.originalKey).toBeTruthy();

    const original = await fileUrl(anna.session, photoId, 'original', true);
    expect(original?.contentType).toBe('image/jpeg');
    const bytes = await bytesOf(original!.url);
    const meta = await sharp(bytes).metadata();
    expect([meta.width, meta.height]).toEqual([3000, 2000]);
    expect(meta.exif).toBeUndefined();
    const { createHash } = await import('node:crypto');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(row.file.sha256);
    // The display copy stays small; the download is named after what it is.
    expect(
      (await sharp(await bytesOf((await fileUrl(anna.session, photoId, 'full'))!.url)).metadata())
        .width,
    ).toBe(2048);
    expect(decodeURIComponent(original!.url)).toMatch(/photo\.jpg/);
  });
});

describe.skipIf(!hasFfmpeg)('videos', () => {
  let playable: string;
  let converted: string;

  it('are stripped of location data, given a poster, and play as filmed when H.264', async () => {
    const res = await t.upload(anna.session, tripId, 'video', clip('h264.mp4', 2, 'libx264'), {
      type: 'video/mp4',
      name: 'Boat ride.mp4',
    });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.body.file).toMatchObject({ contentType: 'video/mp4', durationSec: 2 });
    expect(res.body.file.key).toBeUndefined();
    playable = (await t.ok('addPhoto', { tripId, uploadId: res.body.uploadId }, anna.session))
      .photoId;

    const row = await photoRow(playable);
    expect(row.mediaType).toBe('video');
    expect(row.processing).toBeUndefined();
    expect(row.takenAt.iso).toBe('2026-12-07T10:00:00.000Z');
    expect((await fileUrl(anna.session, playable, 'thumb'))?.contentType).toBe('image/webp');

    const stored = join(dir, 'stored.mp4');
    writeFileSync(stored, await bytesOf((await fileUrl(anna.session, playable, 'play'))!.url));
    const probe = JSON.parse(
      execFileSync('ffprobe', [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        stored,
      ]).toString(),
    );
    expect(JSON.stringify(probe.format.tags ?? {})).not.toMatch(/location|59\.3293/);
  });

  it('get a playable copy from the worker when browsers cannot play them', async () => {
    const uploadId = (
      await t.upload(anna.session, tripId, 'video', clip('mpeg4.mp4', 2, 'mpeg4'), {
        type: 'video/mp4',
        name: 'old-camera.mp4',
      })
    ).body.uploadId;
    converted = (await t.ok('addPhoto', { tripId, uploadId }, anna.session)).photoId;
    expect((await photoRow(converted)).processing).toBe('transcode');

    expect((await transcodeVideos(jobs)).transcoded).toBe(1);
    const row = await photoRow(converted);
    expect(row.processing).toBeUndefined();
    expect(row.file.playKey).toMatch(/-play\.mp4$/);
    const play = join(dir, 'play.mp4');
    writeFileSync(play, await bytesOf((await fileUrl(anna.session, converted, 'play'))!.url));
    const codec = execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=codec_name',
      '-of',
      'csv=p=0',
      play,
    ])
      .toString()
      .trim();
    expect(codec).toBe('h264');
    expect((await transcodeVideos(jobs)).transcoded).toBe(0);
  });

  it('refuses what is not a video, and clips over the length limit', async () => {
    const fake = await t.upload(anna.session, tripId, 'video', Buffer.from('not a video at all'), {
      type: 'video/mp4',
      name: 'fake.mp4',
    });
    expect(fake.status).toBe(415);
    const long = await t.upload(anna.session, tripId, 'video', clip('long.mp4', 5, 'libx264'), {
      type: 'video/mp4',
      name: 'long.mp4',
    });
    expect([long.status, long.body.error]).toEqual([413, 'TOO_LONG']);
  });
});

describe('Download all', () => {
  it('streams a ZIP of what the member can see, with captions', async () => {
    // Ben's hidden photo stays out of Anna's archive.
    const bens = (
      await t.ok(
        'addPhoto',
        { tripId, uploadId: await t.uploaded(ben.session, tripId, 'photo'), caption: 'Oops' },
        ben.session,
      )
    ).photoId;
    await t.ok('setPhotoHidden', { photoId: bens, hidden: true }, owner.session);
    const caption = await t.ok(
      'addPhoto',
      {
        tripId,
        uploadId: await t.uploaded(anna.session, tripId, 'photo'),
        caption: 'Sjökrogen at dusk',
      },
      anna.session,
    );
    expect(caption.photoId).toBeTruthy();

    const { path } = await t.ok('mediaArchiveLink', { tripId }, anna.session);
    const res = await fetch(`${origin()}${path}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    const zip = join(dir, 'trip.zip');
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));

    if (hasUnzip) {
      execFileSync('unzip', ['-tq', zip]);
      const listing = execFileSync('unzip', ['-Z1', zip]).toString();
      expect(listing).toMatch(/captions\.txt/);
      expect(listing.split('\n').filter((l) => l.endsWith('.jpg')).length).toBeGreaterThanOrEqual(
        2,
      );
      const captions = execFileSync('unzip', ['-p', zip, '*/captions.txt']).toString();
      expect(captions).toMatch(/Sjökrogen at dusk/);
      expect(captions).not.toMatch(/Oops/);
    }
  });

  it('lets go of the file it was reading when a download stops (security-review-2.md, S31)', async () => {
    const store = t.server.files;
    const get = store.get.bind(store);
    const stalled: Readable[] = [];
    // Every file arrives as a stream that sends a little and then stalls.
    store.get = async (key: string) => {
      const real = await get(key);
      if (!real) return real;
      const body = new Readable({ read() {} });
      body.push(Buffer.alloc(1024));
      stalled.push(body);
      return { ...real, body };
    };
    try {
      const { path } = await t.ok('mediaArchiveLink', { tripId }, anna.session);
      const aborter = new AbortController();
      const res = await fetch(`${origin()}${path}`, { signal: aborter.signal });
      const reader = res.body!.getReader();
      await reader.read();
      // One archive at a time per person.
      expect((await fetch(`${origin()}${path}`)).status).toBe(429);
      aborter.abort();
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(stalled.length).toBeGreaterThan(0);
      expect(stalled.every((body) => body.destroyed)).toBe(true);
    } finally {
      store.get = get;
    }
    // The person may download again.
    const { path } = await t.ok('mediaArchiveLink', { tripId }, anna.session);
    const again = await fetch(`${origin()}${path}`);
    expect(again.status).toBe(200);
    await again.arrayBuffer();
  });

  it('refuses a changed or foreign link', async () => {
    const { path } = await t.ok('mediaArchiveLink', { tripId }, anna.session);
    expect((await fetch(`${origin()}${path.replace(/sig=[^&]+/, 'sig=nope')}`)).status).toBe(403);
    const other = (await t.ok('createTrip', sampleTrip, owner.session)).tripId;
    expect((await fetch(`${origin()}${path.replace(tripId, other)}`)).status).toBe(403);
    expect((await t.call('mediaArchiveLink', { tripId: other }, anna.session)).code).toBe(101);
  });
});

describe('integrity check', () => {
  it('finds a stored original that went missing, and audits it', async () => {
    const id = (
      await t.ok(
        'addPhoto',
        { tripId, uploadId: await t.uploaded(anna.session, tripId, 'photo') },
        anna.session,
      )
    ).photoId;
    const row = await photoRow(id);
    await t.deps.files.delete([row.file.originalKey]);
    const result = await verifyMedia(jobs, new Date(), 500);
    expect(result.missing).toBe(1);
    expect(result.checked).toBeGreaterThan(1);
    const audits = await mongo
      .db()
      .collection('AuditLog')
      .find({ action: 'media_missing' })
      .toArray();
    expect(audits.map((a) => a.target)).toContain(row.file.originalKey);
    // Checked again only after 30 days.
    expect((await verifyMedia(jobs, new Date(), 500)).checked).toBe(0);
  });
});
