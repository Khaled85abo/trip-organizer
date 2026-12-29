import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';
import busboy from 'busboy';
import { Router, type Request, type Response } from 'express';
import {
  objectIdSchema,
  uploadPurposes,
  uploadRules,
  VOICE_MAX_SECONDS,
  VOICE_SLACK_SECONDS,
  type StoredFile,
  type UploadError,
  type UploadPurpose,
} from '@trip-organizer/shared';
import { master, tripAccess, type ParseUser } from '../cloud/context';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import { createGate } from '../files/gate';
import {
  cleanFileName,
  imageGate,
  imagePixels,
  MAX_PIXELS,
  processUpload,
  UploadRefused,
} from '../files/process';
import {
  playsEverywhere,
  posterFrame,
  probeVideo,
  stripVideo,
  videoToolsAvailable,
  type VideoTools,
} from '../files/video';
import { encodeVoice, probeVoice } from '../files/voice';
import {
  byteRange,
  contentDisposition,
  mediaSigningSecret,
  verifyMediaUrl,
  sha256File,
  type FileStore,
} from '../files/store';
import type { Logger } from '../logger';

/**
 * `POST /uploads?tripId=…&purpose=…` takes one file as multipart form data
 * (docs/06-architecture.md#files). The caller's Parse session token comes in
 * `X-Parse-Session-Token`. The file is checked, re-encoded and stored, and an
 * `Upload` is recorded for a Cloud function to claim.
 *
 * `GET /media/<key>` serves files kept in GridFS behind a signed, expiring URL
 * from `fileUrls`. With S3, browsers fetch presigned URLs from the bucket.
 */
export interface FileRoutesDeps {
  Parse: () => ParseSdk;
  config: ServerConfig;
  logger: Logger;
  files: FileStore;
}

const UPLOADS_PER_WINDOW = 60;
const WINDOW_MS = 10 * 60_000;

/** Per-user upload budget in memory: enough to stop a runaway client, not a quota. */
function rateLimiter() {
  const seen = new Map<string, number[]>();
  return (userId: string, now = Date.now()) => {
    const recent = (seen.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= UPLOADS_PER_WINDOW) {
      seen.set(userId, recent);
      return false;
    }
    recent.push(now);
    seen.set(userId, recent);
    if (seen.size > 10_000) seen.delete(seen.keys().next().value!);
    return true;
  };
}

function cors(config: ServerConfig, req: Request, res: Response, methods: string) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && config.CORS_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', methods);
    res.setHeader(
      'Access-Control-Allow-Headers',
      'X-Parse-Application-Id, X-Parse-Session-Token, Content-Type',
    );
    res.setHeader('Access-Control-Max-Age', '600');
  }
}

const refuse = (res: Response, status: number, error: UploadError | 'INVALID' | 'SIGN_IN') =>
  res.status(status).json({ error });

/** The client went away before its upload arrived. */
class UploadAborted extends Error {}

/**
 * Calls `onAbort` if the request is closed before all of it arrived: without
 * this, an abandoned upload's promise never settled, and its bytes (or its
 * temporary file and folder) stayed until the server restarted
 * (docs/plans/security-review-2.md, S26).
 */
function watchAbort(req: Request, onAbort: () => void) {
  const onClose = () => {
    if (!req.complete) onAbort();
  };
  req.once('close', onClose);
  return () => req.off('close', onClose);
}

/** Reads the single file of a multipart request, stopping at the purpose's size limit. */
function readFile(req: Request, maxBytes: number) {
  return new Promise<{ bytes: Buffer; name?: string } | 'TOO_LARGE' | null>((resolve, reject) => {
    let parser: busboy.Busboy;
    try {
      // Browsers send file names as UTF-8; busboy assumes Latin-1 unless told.
      parser = busboy({
        headers: req.headers,
        defParamCharset: 'utf8',
        limits: { files: 1, fields: 0, fileSize: maxBytes },
      });
    } catch {
      resolve(null);
      return;
    }
    let result: { bytes: Buffer; name?: string } | 'TOO_LARGE' | null = null;
    let file: (NodeJS.ReadableStream & { destroy(): void }) | undefined;
    const unwatch = watchAbort(req, () => {
      req.unpipe(parser);
      file?.destroy();
      parser.destroy();
      reject(new UploadAborted());
    });
    parser.on('file', (_field, stream, info) => {
      file = stream;
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('limit', () => {
        result = 'TOO_LARGE';
        chunks.length = 0;
        stream.resume();
      });
      stream.on('end', () => {
        if (result !== 'TOO_LARGE') result = { bytes: Buffer.concat(chunks), name: info.filename };
      });
    });
    parser.on('error', (err) => {
      unwatch();
      reject(err);
    });
    parser.on('close', () => {
      unwatch();
      resolve(result);
    });
    req.pipe(parser);
  });
}

/** Runs `work` with a fresh temporary folder, removed afterwards whatever happens. */
async function withTempDir<T>(root: string | undefined, work: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(root ?? tmpdir(), TEMP_PREFIX));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Writes the single file of a multipart request to disk, stopping at `maxBytes`. */
function spoolFile(req: Request, maxBytes: number, path: string) {
  return new Promise<{ name?: string; size: number } | 'TOO_LARGE' | null>((resolve, reject) => {
    let parser: busboy.Busboy;
    try {
      parser = busboy({
        headers: req.headers,
        defParamCharset: 'utf8',
        limits: { files: 1, fields: 0, fileSize: maxBytes },
      });
    } catch {
      resolve(null);
      return;
    }
    let result: { name?: string; size: number } | 'TOO_LARGE' | null = null;
    let writing: Promise<void> = Promise.resolve();
    let file: (NodeJS.ReadableStream & { destroy(error?: Error): void }) | undefined;
    const unwatch = watchAbort(req, () => {
      const aborted = new UploadAborted();
      req.unpipe(parser);
      // Destroying the file stream ends the pipeline and closes the temp file.
      file?.destroy(aborted);
      parser.destroy();
      reject(aborted);
    });
    parser.on('file', (_field, stream, info) => {
      file = stream;
      let size = 0;
      stream.on('data', (chunk: Buffer) => (size += chunk.length));
      stream.on('limit', () => {
        result = 'TOO_LARGE';
      });
      writing = pipeline(stream, createWriteStream(path)).then(() => {
        if (result !== 'TOO_LARGE') result = size ? { name: info.filename, size } : null;
      });
      writing.catch(() => undefined);
    });
    parser.on('error', (err) => {
      unwatch();
      reject(err);
    });
    parser.on('close', () => {
      unwatch();
      writing.then(() => resolve(result), reject);
    });
    req.pipe(parser);
  });
}

const MB = 1024 * 1024;
const TEMP_PREFIX = 'trip-upload-';

/**
 * Removes temporary upload folders left from before a restart: none of them
 * belongs to a request still running.
 */
export async function removeStaleUploads(root: string | undefined, olderThanMs = 2 * 3600_000) {
  const dir = root ?? tmpdir();
  const entries = await readdir(dir).catch(() => [] as string[]);
  for (const name of entries) {
    if (!name.startsWith(TEMP_PREFIX)) continue;
    const path = join(dir, name);
    const info = await stat(path).catch(() => null);
    if (info && Date.now() - info.mtimeMs > olderThanMs) {
      await rm(path, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

/** One video is checked and rewritten at a time per server: ffmpeg is heavy on CPU and disk. */
const videoGate = createGate({ maxJobs: 1, capacity: 1 });
/** Voice messages are short: two at a time are measured and written again. */
const voiceGate = createGate({ maxJobs: 2, capacity: 2 });
/** Uploads one person may have in flight at once. The app sends them one by one. */
const MAX_UPLOADS_IN_FLIGHT = 2;

/**
 * A video: checked by what is inside, rewritten without metadata, given a
 * poster, and stored. Browsers that cannot play it get a converted copy from
 * the worker later (`needsTranscode`).
 */
async function processVideo(options: {
  tools: VideoTools;
  dir: string;
  input: string;
  name?: string;
  base: string;
  files: FileStore;
  maxSeconds: number;
}): Promise<StoredFile> {
  const { tools, dir, input, base, files } = options;
  const probe = await probeVideo(tools, input);
  if (!probe) throw new UploadRefused('UNSUPPORTED_TYPE', 415);
  if (probe.durationSec > options.maxSeconds) throw new UploadRefused('TOO_LONG', 413);

  const ext = probe.container === 'mp4' ? 'mp4' : 'webm';
  const contentType = probe.container === 'mp4' ? 'video/mp4' : 'video/webm';
  const stripped = join(dir, `out.${ext}`);
  await stripVideo(tools, input, stripped, probe.container).catch(() => {
    throw new UploadRefused('UNSUPPORTED_TYPE', 415);
  });
  // Only the stripped copy is needed from here: free the space now.
  await rm(input, { force: true });

  const frame = await posterFrame(tools, stripped, Math.min(1, probe.durationSec / 3)).catch(
    () => null,
  );
  const poster = frame
    ? await imageGate.run(probe.width * probe.height, () =>
        sharp(frame, { limitInputPixels: MAX_PIXELS })
          .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 76 })
          .toBuffer(),
      )
    : null;
  const dominant = poster ? (await sharp(poster).stats()).dominant : null;

  const key = `${base}.${ext}`;
  const thumbKey = poster ? `${base}-poster.webp` : undefined;
  await files.putFile(key, stripped, contentType);
  if (poster && thumbKey) await files.put(thumbKey, poster, 'image/webp');
  const { size } = (await files.stat(key)) ?? { size: 0 };
  const name = cleanFileName(options.name);
  const hex = (n: number) => n.toString(16).padStart(2, '0');
  return {
    key,
    ...(thumbKey ? { thumbKey } : {}),
    contentType,
    size,
    width: probe.width,
    height: probe.height,
    durationSec: probe.durationSec,
    sha256: await sha256File(stripped),
    ...(dominant ? { dominant: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}` } : {}),
    ...(name ? { name } : {}),
    ...(probe.takenAt ? { takenAt: probe.takenAt } : {}),
    ...(playsEverywhere(probe) ? {} : { needsTranscode: true }),
  };
}

/** A voice message: measured, and written again as the one format every phone plays. */
async function processVoice(options: {
  tools: VideoTools;
  dir: string;
  input: string;
  base: string;
  files: FileStore;
}): Promise<StoredFile> {
  const { tools, dir, input, base, files } = options;
  const probe = await probeVoice(tools, input);
  if (!probe) throw new UploadRefused('UNSUPPORTED_TYPE', 415);
  if (probe.durationSec > VOICE_MAX_SECONDS + VOICE_SLACK_SECONDS) {
    throw new UploadRefused('TOO_LONG', 413);
  }
  const written = join(dir, 'voice.m4a');
  await encodeVoice(tools, input, written, probe.container).catch(() => {
    throw new UploadRefused('UNSUPPORTED_TYPE', 415);
  });
  const key = `${base}.m4a`;
  await files.putFile(key, written, 'audio/mp4');
  const { size } = await stat(written);
  // Its name on the phone says nothing worth keeping.
  return {
    key,
    contentType: 'audio/mp4',
    size,
    durationSec: probe.durationSec,
    peaks: probe.peaks,
  };
}

export function fileRoutes({ Parse: getParse, config, logger, files }: FileRoutesDeps): Router {
  const router = Router();
  const allow = rateLimiter();
  const secret = mediaSigningSecret(config);
  const inFlight = new Map<string, number>();
  // Temporary space for videos: each needs twice its size while it is rewritten.
  const tmpBudget = config.UPLOAD_TMP_BUDGET_MB * MB;
  const diskGate = createGate({ maxJobs: 16, capacity: tmpBudget });
  if (2 * config.VIDEO_MAX_MB * MB > tmpBudget) {
    logger.warn(
      { VIDEO_MAX_MB: config.VIDEO_MAX_MB, UPLOAD_TMP_BUDGET_MB: config.UPLOAD_TMP_BUDGET_MB },
      'The largest videos need twice VIDEO_MAX_MB of temporary space; they will be refused',
    );
  }
  void removeStaleUploads(config.UPLOAD_TMP_DIR);

  router.options('/uploads', (req, res) => {
    cors(config, req, res, 'POST');
    res.status(204).end();
  });

  /** Bytes a person stored in the last 24 hours (display copies and originals). */
  async function storedToday(user: ParseUser): Promise<number> {
    const Parse = getParse();
    const rows = await new Parse.Query('Upload')
      .equalTo('uploader', user)
      .greaterThan('createdAt', new Date(Date.now() - 24 * 3600_000))
      .select('file')
      .limit(1000)
      .find(master);
    return rows.reduce((sum, row) => {
      const file = row.get('file') as StoredFile | undefined;
      return sum + (file?.size ?? 0) + (file?.originalSize ?? 0);
    }, 0);
  }

  /** Checks, re-encodes and stores the file; the caller has been allowed to upload it. */
  async function store(
    req: Request,
    purpose: UploadPurpose,
    base: string,
  ): Promise<StoredFile | 'TOO_LARGE' | 'BUSY' | null> {
    const rule = uploadRules[purpose];
    if (purpose === 'video') {
      const tools = { ffmpeg: config.FFMPEG_PATH, ffprobe: config.FFPROBE_PATH };
      if (!(await videoToolsAvailable(tools))) throw new UploadRefused('VIDEO_UNAVAILABLE', 503);
      const declared = Number(req.get('content-length'));
      const maxBytes = Math.min(
        rule.maxBytes,
        config.VIDEO_MAX_MB * MB,
        Number.isFinite(declared) && declared > 0 ? declared : Infinity,
      );
      const reserve = 2 * maxBytes + MB;
      if (reserve > tmpBudget) return 'TOO_LARGE';
      const result = await diskGate.tryRun(reserve, () =>
        withTempDir(config.UPLOAD_TMP_DIR, async (dir) => {
          const spooled = await spoolFile(req, maxBytes, join(dir, 'in'));
          if (spooled === 'TOO_LARGE') return 'TOO_LARGE' as const;
          if (!spooled) return null;
          return videoGate.run(1, () =>
            processVideo({
              tools,
              dir,
              input: join(dir, 'in'),
              name: spooled.name,
              base,
              files,
              maxSeconds: config.VIDEO_MAX_MINUTES * 60,
            }),
          );
        }),
      );
      return result === undefined ? 'BUSY' : result;
    }

    if (purpose === 'voice') {
      const tools = { ffmpeg: config.FFMPEG_PATH, ffprobe: config.FFPROBE_PATH };
      if (!(await videoToolsAvailable(tools))) throw new UploadRefused('VOICE_UNAVAILABLE', 503);
      const result = await diskGate.tryRun(2 * rule.maxBytes, () =>
        withTempDir(config.UPLOAD_TMP_DIR, async (dir) => {
          const input = join(dir, 'in');
          const spooled = await spoolFile(req, rule.maxBytes, input);
          if (spooled === 'TOO_LARGE') return 'TOO_LARGE' as const;
          if (!spooled) return null;
          return voiceGate.run(1, () => processVoice({ tools, dir, input, base, files }));
        }),
      );
      return result === undefined ? 'BUSY' : result;
    }

    const file = await readFile(req, rule.maxBytes);
    if (file === 'TOO_LARGE') return 'TOO_LARGE';
    if (!file?.bytes.length) return null;

    const processed = await imageGate.run(await imagePixels(file.bytes), () =>
      processUpload(purpose, file.bytes, file.name),
    );
    const key = `${base}.${processed.main.ext}`;
    const thumbKey = processed.thumb ? `${base}-thumb.${processed.thumb.ext}` : undefined;
    await files.put(key, processed.main.data, processed.main.contentType);
    if (processed.thumb && thumbKey) {
      await files.put(thumbKey, processed.thumb.data, processed.thumb.contentType);
    }
    let original: Partial<StoredFile> = {};
    if (processed.original) {
      const originalKey = `${base}-original.${processed.original.ext}`;
      await files.put(originalKey, processed.original.data, processed.original.contentType);
      original = {
        originalKey,
        sha256: createHash('sha256').update(processed.original.data).digest('hex'),
      };
    }
    return { key, ...(thumbKey ? { thumbKey } : {}), ...processed.info, ...original };
  }

  router.post('/uploads', async (req, res) => {
    cors(config, req, res, 'POST');
    const Parse = getParse();
    let counted: string | undefined;
    try {
      if (req.get('X-Parse-Application-Id') !== config.PARSE_APP_ID)
        return refuse(res, 401, 'SIGN_IN');
      const sessionToken = req.get('X-Parse-Session-Token');
      if (!sessionToken) return refuse(res, 401, 'SIGN_IN');
      const user = (await Parse.User.me(sessionToken).catch(() => null)) as ParseUser | null;
      if (!user) return refuse(res, 401, 'SIGN_IN');

      const tripId = objectIdSchema.safeParse(req.query.tripId);
      const purpose = req.query.purpose as UploadPurpose;
      if (!tripId.success || !uploadPurposes.includes(purpose)) return refuse(res, 400, 'INVALID');
      // Several uploads at once from one person used up the server's memory (S25).
      if ((inFlight.get(user.id!) ?? 0) >= MAX_UPLOADS_IN_FLIGHT) {
        return refuse(res, 429, 'RATE_LIMITED');
      }
      if (!allow(user.id!)) return refuse(res, 429, 'RATE_LIMITED');
      // Counted before anything is awaited: uploads arriving together would all
      // find the place free.
      counted = user.id!;
      inFlight.set(counted, (inFlight.get(counted) ?? 0) + 1);

      const access = await tripAccess(Parse, tripId.data, user).catch(() => null);
      if (!access) return refuse(res, 403, 'FORBIDDEN');
      const rule = uploadRules[purpose];
      if (rule.organizersOnly && !access.isOrganizer) return refuse(res, 403, 'FORBIDDEN');

      // A daily storage budget per person (S50): what they stored in the last
      // 24 hours, and what this request says it carries.
      const declared = Number(req.get('content-length')) || 0;
      if ((await storedToday(user)) + declared > config.UPLOAD_DAILY_MB * MB) {
        return refuse(res, 429, 'RATE_LIMITED');
      }

      // Scene sets are shared between trips, so their plates are stored outside any one trip.
      const random = randomBytes(16).toString('base64url');
      const base =
        purpose === 'scene' ? `scenes/${random}` : `trips/${tripId.data}/${purpose}/${random}`;
      const stored = await store(req, purpose, base);
      if (stored === 'TOO_LARGE') return refuse(res, 413, 'TOO_LARGE');
      if (stored === 'BUSY') return refuse(res, 429, 'RATE_LIMITED');
      if (!stored) return refuse(res, 400, 'INVALID');

      const upload = new Parse.Object('Upload');
      upload.set({
        trip: access.trip,
        uploader: user,
        purpose,
        status: 'pending',
        file: stored,
      });
      upload.setACL(new Parse.ACL());
      await upload.save(null, master);
      // The browser gets what it shows; storage keys stay on the server.
      const { key: _key, thumbKey: _thumb, originalKey: _orig, playKey: _play, ...info } = stored;
      return res.status(201).json({ uploadId: upload.id, file: info });
    } catch (err) {
      if (err instanceof UploadAborted) return undefined;
      if (err instanceof UploadRefused) return refuse(res, err.status, err.reason);
      logger.error({ err: (err as Error).message }, 'Upload failed');
      return res.status(500).json({ error: 'GENERIC' });
    } finally {
      if (counted) {
        const left = (inFlight.get(counted) ?? 1) - 1;
        if (left > 0) inFlight.set(counted, left);
        else inFlight.delete(counted);
      }
    }
  });

  if (files.kind === 'gridfs') {
    router.get('/media/{*key}', async (req, res) => {
      cors(config, req, res, 'GET');
      const segments = (req.params as { key?: string[] }).key ?? [];
      const key = segments.join('/');
      const problem = verifyMediaUrl(secret, key, req.query);
      if (problem) return res.status(403).json({ error: problem });
      const info = await files.stat(key).catch(() => null);
      if (!info) return res.status(404).json({ error: 'NOT_FOUND' });
      // An iPhone plays sound and video only from a server that answers parts of a file.
      const range = byteRange(req.headers.range, info.size);
      if (range === 'NONE') {
        res.setHeader('Content-Range', `bytes */${info.size}`);
        return res.status(416).end();
      }
      const stored = await files.get(key, range ?? undefined).catch(() => null);
      if (!stored) return res.status(404).json({ error: 'NOT_FOUND' });
      const exp = Number(req.query.exp);
      const download = typeof req.query.dl === 'string' ? req.query.dl : undefined;
      res.setHeader('Content-Type', stored.contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      if (range) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${info.size}`);
      }
      res.setHeader('Content-Length', String(range ? range.end - range.start + 1 : stored.size));
      res.setHeader(
        'Cache-Control',
        `private, max-age=${Math.max(0, exp - Math.floor(Date.now() / 1000))}, immutable`,
      );
      res.setHeader(
        'Content-Disposition',
        contentDisposition(download ? 'attachment' : 'inline', download),
      );
      // Signed URLs are the access check; the app on another origin shows them.
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      // A PDF opened in a tab needs the browser's viewer; images are inert anyway.
      res.removeHeader('Content-Security-Policy');
      if (stored.contentType !== 'application/pdf') {
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      }
      // `pipeline` closes the file when the client goes away (a seek in a video
      // aborts the request); `pipe` kept it open (S31).
      await pipeline(stored.body, res).catch(() => res.destroy());
    });
  }

  return router;
}
