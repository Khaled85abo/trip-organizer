import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { uploadRules, type StoredFile } from '@trip-organizer/shared';
import { audit, master, type ParseObject } from '../cloud/context';
import { transcodeForPlayback, videoToolsAvailable } from '../files/video';
import type { JobContext } from './jobs';

/**
 * Media jobs (docs/06-architecture.md#files): a playable copy for videos
 * browsers cannot play as filmed, and a regular check that every stored
 * original is still there, at its recorded size, for as long as the trip
 * exists. They can run in their own worker (WORKER_JOBS=media) with more CPU.
 */
/**
 * Longer than ffmpeg may run on one video (4 hours, files/video.ts): a shorter
 * lease let a second media worker take a video still being converted (S49).
 */
const LEASE_MS = 4 * 3600_000 + 15 * 60_000;
const MAX_ATTEMPTS = 3;
const VERIFY_EVERY_DAYS = 30;
const DAY = 24 * 3600_000;

/** Converts one waiting video, claimed with a lease so two workers never take the same one. */
export async function transcodeVideos({ Parse, deps, db }: JobContext, now = new Date()) {
  const tools = { ffmpeg: deps.config.FFMPEG_PATH, ffprobe: deps.config.FFPROBE_PATH };
  if (!(await videoToolsAvailable(tools))) return { transcoded: 0 };
  const claimed = await db.collection('Photo').findOneAndUpdate(
    {
      processing: 'transcode',
      $or: [{ leaseUntil: { $exists: false } }, { leaseUntil: { $lt: now } }],
    },
    {
      $set: {
        leaseUntil: new Date(Math.max(now.getTime(), Date.now()) + LEASE_MS),
        _updated_at: now,
      },
      $inc: { attempts: 1 },
    },
    { returnDocument: 'after' },
  );
  if (!claimed) return { transcoded: 0 };
  const photo = await new Parse.Query('Photo')
    .get(claimed._id as unknown as string, master)
    .catch(() => null);
  if (!photo) return { transcoded: 0 };
  const file = photo.get('file') as StoredFile;

  const dir = await mkdtemp(join(deps.config.UPLOAD_TMP_DIR ?? tmpdir(), 'trip-transcode-'));
  try {
    const source = await deps.files.get(file.key);
    if (!source) throw new Error('The original is missing');
    const input = join(dir, 'in');
    const output = join(dir, 'play.mp4');
    await pipeline(source.body, createWriteStream(input));
    await transcodeForPlayback(tools, input, output, uploadRules.video.maxSide);
    const playKey = `${file.key.replace(/\.[a-z0-9]+$/i, '')}-play.mp4`;
    await deps.files.putFile(playKey, output, 'video/mp4');
    const { needsTranscode: _done, ...rest } = file;
    photo.set('file', { ...rest, playKey });
    photo.unset('processing');
    photo.unset('leaseUntil');
    await photo.save(null, master);
    return { transcoded: 1 };
  } catch (err) {
    deps.logger.error({ err: (err as Error).message, photo: photo.id }, 'Transcoding failed');
    if (((claimed.attempts as number) ?? MAX_ATTEMPTS) >= MAX_ATTEMPTS) {
      // The original still plays where the browser can; nothing is lost.
      photo.set('processing', 'failed');
      photo.unset('leaseUntil');
      await photo.save(null, master).catch(() => undefined);
    }
    return { transcoded: 0 };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Checks that stored photos and videos are still there at their recorded
 * size, oldest check first, every 30 days per item. A missing file is logged
 * as an error and audited, for the operators to restore from backup.
 */
export async function verifyMedia({ Parse, deps }: JobContext, now = new Date(), batch = 50) {
  const cutoff = new Date(now.getTime() - VERIFY_EVERY_DAYS * DAY);
  const due = await Parse.Query.or(
    new Parse.Query('Photo').doesNotExist('verifiedAt'),
    new Parse.Query('Photo').lessThan('verifiedAt', cutoff),
  )
    .ascending('verifiedAt')
    .include('trip')
    .limit(batch)
    .find(master);
  let missing = 0;
  for (const photo of due) {
    const file = photo.get('file') as StoredFile;
    const checks: [string, number | undefined][] = [
      [file.key, file.originalKey ? undefined : file.size],
      ...(file.originalKey ? ([[file.originalKey, file.originalSize]] as [string, number][]) : []),
    ];
    for (const [key, size] of checks) {
      const found = await deps.files.stat(key).catch(() => null);
      if (!found || (size !== undefined && found.size !== size)) {
        missing += 1;
        deps.logger.error(
          { photo: photo.id, key, expected: size, found: found?.size ?? null },
          'Stored media is missing or changed',
        );
        await audit(Parse, {
          trip: photo.get('trip') as ParseObject,
          actorType: 'system',
          action: 'media_missing',
          target: key,
        });
      }
    }
    photo.set('verifiedAt', now);
  }
  await Parse.Object.saveAll(due, master);
  return { checked: due.length, missing };
}
