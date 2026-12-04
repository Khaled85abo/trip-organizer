import { randomBytes } from 'node:crypto';
import busboy from 'busboy';
import { Router, type Request, type Response } from 'express';
import {
  objectIdSchema,
  uploadPurposes,
  uploadRules,
  type UploadError,
  type UploadPurpose,
} from '@trip-organizer/shared';
import { master, tripAccess, type ParseUser } from '../cloud/context';
import type { ParseSdk } from '../cloud/types';
import type { ServerConfig } from '../config';
import { processUpload, UploadRefused } from '../files/process';
import {
  contentDisposition,
  mediaSigningSecret,
  verifyMediaUrl,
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

      const file = await readFile(req, rule.maxBytes);
      if (file === 'TOO_LARGE') return refuse(res, 413, 'TOO_LARGE');
      if (!file?.bytes.length) return refuse(res, 400, 'INVALID');

      const processed = await processUpload(purpose, file.bytes, file.name);
      const base = `trips/${tripId.data}/${purpose}/${randomBytes(16).toString('base64url')}`;
      const key = `${base}.${processed.main.ext}`;
      const thumbKey = processed.thumb ? `${base}-thumb.${processed.thumb.ext}` : undefined;
      await files.put(key, processed.main.data, processed.main.contentType);
      if (processed.thumb && thumbKey) {
        await files.put(thumbKey, processed.thumb.data, processed.thumb.contentType);
      }

      const upload = new Parse.Object('Upload');
      upload.set({
        trip: access.trip,
        uploader: user,
        purpose,
        status: 'pending',
        file: { key, ...(thumbKey ? { thumbKey } : {}), ...processed.info },
      });
      upload.setACL(new Parse.ACL());
      await upload.save(null, master);
      return res.status(201).json({ uploadId: upload.id, file: processed.info });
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
