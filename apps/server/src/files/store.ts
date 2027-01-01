import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat as fsStat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GridFSBucket, MongoClient } from 'mongodb';
import type { ServerConfig } from '../config';

/**
 * Where uploaded files live (docs/06-architecture.md#files). Files are never
 * public: a Cloud function checks the caller's access to the object a file
 * belongs to, then hands out a URL that works for a few minutes.
 *
 * - **S3** (MinIO locally, object storage in production): a private bucket and
 *   presigned GET URLs.
 * - **GridFS** (MongoDB) when no S3 endpoint is configured, as in tests and a
 *   bare `npm run dev`: the server streams files itself at `/media/<key>`,
 *   behind an HMAC-signed, expiring URL.
 */
export interface FileStore {
  readonly kind: 's3' | 'gridfs';
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Stores a file from disk without reading it into memory (videos). */
  putFile(key: string, path: string, contentType: string): Promise<void>;
  /** The stored size of a file, or null when it is missing (the worker's integrity check). */
  stat(key: string): Promise<{ size: number } | null>;
  /** A file, or only the part `range` names (both ends included). `size` is the whole file's. */
  get(
    key: string,
    range?: ByteRange,
  ): Promise<{ body: Readable; contentType: string; size: number } | null>;
  /** Deletes files; answers the keys that could not be deleted (none when all went). */
  delete(keys: string[]): Promise<string[]>;
  /** A URL a browser can GET until `expiresAt`. `download` names the file and asks to save it. */
  signedUrl(key: string, options: SignedUrlOptions): Promise<string>;
  close(): Promise<void>;
}

export interface ByteRange {
  start: number;
  end: number;
}

/**
 * The part of a file a `Range` header asks for: null for all of it (no header,
 * or one we need not follow, such as several parts), `NONE` when the file has
 * no such part.
 */
export function byteRange(header: string | undefined, size: number): ByteRange | null | 'NONE' {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  // `-500` asks for the last 500 bytes.
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start < size && start <= end ? { start, end } : 'NONE';
}

export interface SignedUrlOptions {
  expiresAt: Date;
  download?: string;
}

/**
 * URLs are valid for at least `minSeconds` and expire on a fixed grid, so the
 * same file asked for twice within a window gets the same URL and the
 * browser's cache can answer the second time.
 */
export function urlExpiry(now = Date.now(), minSeconds = 15 * 60, gridSeconds = 10 * 60): Date {
  const earliest = Math.floor(now / 1000) + minSeconds;
  return new Date(Math.ceil(earliest / gridSeconds) * gridSeconds * 1000);
}

// --- Signed URLs for files the server serves itself ---

function signature(secret: string, key: string, exp: number, download: string) {
  return createHmac('sha256', secret).update(`${key}\n${exp}\n${download}`).digest('base64url');
}

export function mediaSigningSecret(
  config: Pick<ServerConfig, 'FILES_SIGNING_SECRET' | 'PARSE_MASTER_KEY'>,
) {
  return (
    config.FILES_SIGNING_SECRET ??
    createHmac('sha256', config.PARSE_MASTER_KEY).update('trip-organizer/files').digest('hex')
  );
}

export function signMediaUrl(
  baseUrl: string,
  secret: string,
  key: string,
  { expiresAt, download }: SignedUrlOptions,
): string {
  const exp = Math.floor(expiresAt.getTime() / 1000);
  const url = new URL(
    `${baseUrl.replace(/\/$/, '')}/media/${key.split('/').map(encodeURIComponent).join('/')}`,
  );
  url.searchParams.set('exp', String(exp));
  if (download) url.searchParams.set('dl', download);
  url.searchParams.set('sig', signature(secret, key, exp, download ?? ''));
  return url.toString();
}

/** Checks a `/media` request. Returns the reason it is refused, or null. */
export function verifyMediaUrl(
  secret: string,
  key: string,
  query: { exp?: unknown; sig?: unknown; dl?: unknown },
  now = Date.now(),
): 'EXPIRED' | 'BAD_SIGNATURE' | null {
  const exp = Number(query.exp);
  const sig = typeof query.sig === 'string' ? query.sig : '';
  const download = typeof query.dl === 'string' ? query.dl : '';
  if (!Number.isInteger(exp) || !sig) return 'BAD_SIGNATURE';
  const expected = Buffer.from(signature(secret, key, exp, download));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'BAD_SIGNATURE';
  if (exp * 1000 < now) return 'EXPIRED';
  return null;
}

/** A Content-Disposition value with an ASCII fallback and the UTF-8 name (RFC 6266). */
export function contentDisposition(kind: 'inline' | 'attachment', name?: string) {
  if (!name) return kind;
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

// --- GridFS ---

export function gridFsStore(options: {
  databaseURI: string;
  /** The server's public base URL (scheme, host, port), where `/media` is mounted. */
  publicBaseUrl: string;
  secret: string;
}): FileStore {
  const client = new MongoClient(options.databaseURI);
  let bucket: Promise<GridFSBucket> | undefined;
  const open = () =>
    (bucket ??= client.connect().then((c) => new GridFSBucket(c.db(), { bucketName: 'uploads' })));

  return {
    kind: 'gridfs',
    async put(key, body, contentType) {
      const b = await open();
      await new Promise<void>((resolve, reject) => {
        const stream = b.openUploadStream(key, { metadata: { contentType } });
        stream.once('finish', () => resolve());
        stream.once('error', reject);
        stream.end(body);
      });
    },
    async putFile(key, path, contentType) {
      const b = await open();
      await pipeline(
        createReadStream(path),
        b.openUploadStream(key, { metadata: { contentType } }),
      );
    },
    async stat(key) {
      const b = await open();
      const file = await b.find({ filename: key }).sort({ uploadDate: -1 }).limit(1).next();
      return file ? { size: file.length } : null;
    },
    async get(key, range) {
      const b = await open();
      const file = await b.find({ filename: key }).sort({ uploadDate: -1 }).limit(1).next();
      if (!file) return null;
      return {
        // GridFS counts to the byte after the last one.
        body: b.openDownloadStream(
          file._id,
          range ? { start: range.start, end: range.end + 1 } : undefined,
        ),
        contentType:
          (file.metadata?.contentType as string | undefined) ?? 'application/octet-stream',
        size: file.length,
      };
    },
    async delete(keys) {
      if (!keys.length) return [];
      const b = await open();
      const files = await b.find({ filename: { $in: keys } }).toArray();
      const results = await Promise.allSettled(files.map((f) => b.delete(f._id)));
      return files.filter((_, i) => results[i]!.status === 'rejected').map((f) => f.filename);
    },
    async signedUrl(key, urlOptions) {
      return signMediaUrl(options.publicBaseUrl, options.secret, key, urlOptions);
    },
    async close() {
      await client.close();
    },
  };
}

// --- S3 ---

/** The most keys one DeleteObjects request takes. */
export const S3_DELETE_BATCH = 1000;

export function s3Store(
  config: Pick<
    ServerConfig,
    | 'S3_ENDPOINT'
    | 'S3_PUBLIC_ENDPOINT'
    | 'S3_BUCKET'
    | 'S3_REGION'
    | 'S3_ACCESS_KEY'
    | 'S3_SECRET_KEY'
  >,
): FileStore {
  const clientFor = (endpoint: string | undefined) =>
    new S3Client({
      ...(endpoint ? { endpoint } : {}),
      region: config.S3_REGION,
      forcePathStyle: true,
      // No timeouts by default: a stalled transfer held one of the client's 50
      // sockets for ever, and once all were held every upload waited
      // (docs/plans/security-review-2.md, S31). `requestTimeout` is idle time.
      requestHandler: { connectionTimeout: 5_000, requestTimeout: 60_000 },
      credentials: {
        accessKeyId: config.S3_ACCESS_KEY ?? '',
        secretAccessKey: config.S3_SECRET_KEY ?? '',
      },
    });
  const s3 = clientFor(config.S3_ENDPOINT);
  // Presigning is local maths; it only needs the host browsers will use.
  const presigner = clientFor(config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT);
  const Bucket = config.S3_BUCKET;
  let ready: Promise<void> | undefined;
  const ensureBucket = () =>
    (ready ??= s3
      .send(new HeadBucketCommand({ Bucket }))
      .then(() => undefined)
      .catch(async () => {
        await s3.send(new CreateBucketCommand({ Bucket })).catch((err: { name?: string }) => {
          if (err.name !== 'BucketAlreadyOwnedByYou' && err.name !== 'BucketAlreadyExists')
            throw err;
        });
      })
      .catch((err) => {
        ready = undefined;
        throw err;
      }));

  return {
    kind: 's3',
    async put(key, body, contentType) {
      await ensureBucket();
      await s3.send(
        new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }),
      );
    },
    async putFile(key, path, contentType) {
      await ensureBucket();
      const { size } = await fsStat(path);
      // One PUT holds up to 5 GB; videos are capped well below that (VIDEO_MAX_MB).
      await s3.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: createReadStream(path),
          ContentLength: size,
          ContentType: contentType,
        }),
      );
    },
    async stat(key) {
      try {
        const res = await s3.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { size: res.ContentLength ?? 0 };
      } catch (err) {
        const name = (err as { name?: string }).name;
        if (name === 'NotFound' || name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async get(key, range) {
      try {
        const res = await s3.send(
          new GetObjectCommand({
            Bucket,
            Key: key,
            ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}),
          }),
        );
        if (!res.Body) return null;
        return {
          body: res.Body as Readable,
          contentType: res.ContentType ?? 'application/octet-stream',
          size: Number(res.ContentRange?.split('/')[1]) || (res.ContentLength ?? 0),
        };
      } catch (err) {
        if ((err as { name?: string }).name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async delete(keys) {
      // S3 takes at most 1000 keys per request, and answers failures per key:
      // a bigger request was refused whole, and the files were kept for ever
      // (docs/plans/security-review-2.md, S32).
      const failed: string[] = [];
      for (let i = 0; i < keys.length; i += S3_DELETE_BATCH) {
        const batch = keys.slice(i, i + S3_DELETE_BATCH);
        try {
          const res = await s3.send(
            new DeleteObjectsCommand({
              Bucket,
              Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
            }),
          );
          for (const error of res.Errors ?? []) if (error.Key) failed.push(error.Key);
        } catch {
          failed.push(...batch);
        }
      }
      return failed;
    },
    async signedUrl(key, { expiresAt, download }) {
      // Signed at the start of the current 10-minute window (always in the past), so
      // repeated requests in the window get the same URL.
      const signingDate = new Date(Math.floor(Date.now() / 600_000) * 600_000);
      const expiresIn = Math.max(
        60,
        Math.round((expiresAt.getTime() - signingDate.getTime()) / 1000),
      );
      return getSignedUrl(
        presigner,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ...(download
            ? { ResponseContentDisposition: contentDisposition('attachment', download) }
            : {}),
        }),
        { expiresIn, signingDate },
      );
    },
    async close() {
      s3.destroy();
      presigner.destroy();
    },
  };
}

export function createFileStore(config: ServerConfig, publicBaseUrl: string): FileStore {
  if (config.S3_ENDPOINT) return s3Store(config);
  return gridFsStore({
    databaseURI: config.DATABASE_URI,
    publicBaseUrl,
    secret: mediaSigningSecret(config),
  });
}

/** Reads a stream fully (tests and small files). */
export async function readAll(body: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of Readable.from(body)) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

/** SHA-256 of a file on disk, hex, without reading it into memory. */
export async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}
