import { createHash, randomBytes } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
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
  type StoredFile,
  type UploadError,
  type UploadPurpose,
} from '@trip-organizer/shared';
import { master, tripAccess, type ParseUser } from '../cloud/context';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import { cleanFileName, processUpload, UploadRefused } from '../files/process';
import {
  playsEverywhere,
  posterFrame,
  probeVideo,
  stripVideo,
  videoToolsAvailable,
  type VideoTools,
} from '../files/video';
import {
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
    parser.on('file', (_field, stream, info) => {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('limit', () => {
        result = 'TOO_LARGE';
        stream.resume();
      });
      stream.on('end', () => {
        if (result !== 'TOO_LARGE') result = { bytes: Buffer.concat(chunks), name: info.filename };
      });
    });
    parser.on('error', reject);
    parser.on('close', () => resolve(result));
    req.pipe(parser);
  });
}

/** Runs `work` with a fresh temporary folder, removed afterwards whatever happens. */
async function withTempDir<T>(root: string | undefined, work: (dir: string) => Promise<T>) {
  const dir = await mkdtemp(join(root ?? tmpdir(), 'trip-upload-'));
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
    parser.on('file', (_field, stream, info) => {
      let size = 0;
      stream.on('data', (chunk: Buffer) => (size += chunk.length));
      stream.on('limit', () => {
        result = 'TOO_LARGE';
      });
      writing = pipeline(stream, createWriteStream(path)).then(() => {
        if (result !== 'TOO_LARGE') result = size ? { name: info.filename, size } : null;
      });
    });
    parser.on('error', reject);
    parser.on('close', () => {
      writing.then(() => resolve(result), reject);
    });
    req.pipe(parser);
  });
}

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

  const frame = await posterFrame(tools, stripped, Math.min(1, probe.durationSec / 3)).catch(
    () => null,
  );
  const poster = frame
    ? await sharp(frame)
        .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 76 })
        .toBuffer()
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

export function fileRoutes({ Parse: getParse, config, logger, files }: FileRoutesDeps): Router {
  const router = Router();
  const allow = rateLimiter();
  const secret = mediaSigningSecret(config);

  router.options('/uploads', (req, res) => {
    cors(config, req, res, 'POST');
    res.status(204).end();
  });

  router.post('/uploads', async (req, res) => {
    cors(config, req, res, 'POST');
    const Parse = getParse();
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
      if (!allow(user.id!)) return refuse(res, 429, 'RATE_LIMITED');

      const access = await tripAccess(Parse, tripId.data, user).catch(() => null);
      if (!access) return refuse(res, 403, 'FORBIDDEN');
      const rule = uploadRules[purpose];
      if (rule.organizersOnly && !access.isOrganizer) return refuse(res, 403, 'FORBIDDEN');

      // Scene sets are shared between trips, so their plates are stored outside any one trip.
      const random = randomBytes(16).toString('base64url');
      const base =
        purpose === 'scene' ? `scenes/${random}` : `trips/${tripId.data}/${purpose}/${random}`;
      let stored: StoredFile;
      if (purpose === 'video') {
        const tools = { ffmpeg: config.FFMPEG_PATH, ffprobe: config.FFPROBE_PATH };
        if (!(await videoToolsAvailable(tools))) return refuse(res, 503, 'VIDEO_UNAVAILABLE');
        const maxBytes = Math.min(rule.maxBytes, config.VIDEO_MAX_MB * 1024 * 1024);
        const result = await withTempDir(config.UPLOAD_TMP_DIR, async (dir) => {
          const spooled = await spoolFile(req, maxBytes, join(dir, 'in'));
          if (spooled === 'TOO_LARGE') return 'TOO_LARGE' as const;
          if (!spooled) return null;
          return processVideo({
            tools,
            dir,
            input: join(dir, 'in'),
            name: spooled.name,
            base,
            files,
            maxSeconds: config.VIDEO_MAX_MINUTES * 60,
          });
        });
        if (result === 'TOO_LARGE') return refuse(res, 413, 'TOO_LARGE');
        if (!result) return refuse(res, 400, 'INVALID');
        stored = result;
      } else {
        const file = await readFile(req, rule.maxBytes);
        if (file === 'TOO_LARGE') return refuse(res, 413, 'TOO_LARGE');
        if (!file?.bytes.length) return refuse(res, 400, 'INVALID');

        const processed = await processUpload(purpose, file.bytes, file.name);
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
        stored = { key, ...(thumbKey ? { thumbKey } : {}), ...processed.info, ...original };
      }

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
      if (err instanceof UploadRefused) return refuse(res, err.status, err.reason);
      logger.error({ err: (err as Error).message }, 'Upload failed');
      return res.status(500).json({ error: 'GENERIC' });
    }
  });

  if (files.kind === 'gridfs') {
    router.get('/media/{*key}', async (req, res) => {
      cors(config, req, res, 'GET');
      const segments = (req.params as { key?: string[] }).key ?? [];
      const key = segments.join('/');
      const problem = verifyMediaUrl(secret, key, req.query);
      if (problem) return res.status(403).json({ error: problem });
      const stored = await files.get(key).catch(() => null);
      if (!stored) return res.status(404).json({ error: 'NOT_FOUND' });
      const exp = Number(req.query.exp);
      const download = typeof req.query.dl === 'string' ? req.query.dl : undefined;
      res.setHeader('Content-Type', stored.contentType);
      res.setHeader('Content-Length', String(stored.size));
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
      stored.body.on('error', () => res.destroy());
      stored.body.pipe(res);
    });
  }

  return router;
}
