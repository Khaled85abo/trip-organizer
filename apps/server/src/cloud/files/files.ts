import {
  fileInfoOf,
  fileVariants,
  objectIdSchema,
  type FileVariant,
  type StoredFile,
  type UploadPurpose,
} from '@trip-organizer/shared';
import Parse from 'parse/node';
import { z } from 'zod';
import { urlExpiry } from '../../files/store';
import { fileInfoFields } from '../../schema/files';
import { master, requireUser, type ParseObject, type ParseUser } from '../context';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Files in Cloud Code (docs/06-architecture.md#files).
 *
 * 1. The browser sends the file to `POST /uploads` (src/http/uploads.ts). The
 *    server checks it, re-encodes it and keeps it as a pending `Upload`.
 * 2. A Cloud function that creates the photo, document, cover or avatar calls
 *    `claimUpload`, which checks the upload is the caller's, for this trip and
 *    purpose, and still unclaimed, and returns the `StoredFile` to keep on the
 *    object.
 * 3. To show a file, the browser calls `fileUrls` with object ids. The query
 *    runs with the caller's own session, so ACLs decide which objects come
 *    back; only their files get signed URLs, valid for a few minutes.
 *
 * Fields holding a `StoredFile` are protected from clients: they read the
 * key-free `FileInfo` copy beside each one (`fileInfoFields`), which the
 * classes' beforeSave triggers keep in step through `syncFileInfo`.
 */

/** Which field holds the files of each class. A field holds one `StoredFile` or an array of them. */
const fileFields = new Map<string, string>([
  ['Trip', 'coverImage'],
  ['TripMember', 'avatarImage'],
]);

/**
 * Classes whose files belong to no trip (a weather scene set, shared between
 * trips): the storage prefix their keys must have, in place of `trips/<id>/`.
 */
const sharedPrefixes = new Map<string, string>();

/** Lets a feature area make its class's files readable through `fileUrls`. */
export function registerFileClass(
  className: string,
  field: string,
  options: { sharedPrefix?: string } = {},
) {
  fileFields.set(className, field);
  if (options.sharedPrefix) sharedPrefixes.set(className, options.sharedPrefix);
}

/** Keeps an object's key-free copies in step with its stored files. Call from its beforeSave. */
export function syncFileInfo(object: ParseObject, className: string) {
  for (const { className: owner, field, info } of fileInfoFields) {
    if (owner !== className || !object.dirty(field)) continue;
    const file = object.get(field) as StoredFile | undefined;
    if (file?.key) object.set(info, fileInfoOf(file));
    else object.unset(info);
  }
}

export function storedFilesOf(object: ParseObject, field: string): StoredFile[] {
  const value = object.get(field) as StoredFile | StoredFile[] | undefined;
  if (!value) return [];
  return (Array.isArray(value) ? value : [value]).filter((f) => typeof f?.key === 'string');
}

export function storageKeys(files: (StoredFile | undefined)[]): string[] {
  return files.flatMap((f) =>
    f ? [f.key, f.thumbKey, f.originalKey, f.playKey].filter((k): k is string => Boolean(k)) : [],
  );
}

/** The stored key for a variant: the original falls back to the display copy, a video's player to the video. */
export function variantKey(file: StoredFile, variant: FileVariant): { key: string; type: string } {
  switch (variant) {
    case 'thumb':
      return file.thumbKey
        ? { key: file.thumbKey, type: 'image/webp' }
        : { key: file.key, type: file.contentType };
    case 'original':
      return file.originalKey
        ? { key: file.originalKey, type: file.originalType ?? file.contentType }
        : { key: file.key, type: file.contentType };
    case 'play':
      return file.playKey
        ? { key: file.playKey, type: 'video/mp4' }
        : { key: file.key, type: file.contentType };
    default:
      return { key: file.key, type: file.contentType };
  }
}

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mp4': 'm4a',
  'application/pdf': 'pdf',
};

/** A download name with the extension of what is actually sent ("IMG_2041.HEIC" → "IMG_2041.jpg"). */
export function downloadName(name: string | undefined, type: string, fallback = 'file'): string {
  const ext = extensions[type];
  const stem = (name ?? fallback).replace(/\.[A-Za-z0-9]{1,5}$/, '') || fallback;
  return ext ? `${stem}.${ext}` : stem;
}

/**
 * Deletes files from storage. Never fails the operation that removed them:
 * what storage does not confirm is queued (`FileDeletion`) for the worker to
 * try again, so no file outlives its row unnoticed (S32).
 */
export async function deleteStoredFiles(deps: CloudDeps, files: (StoredFile | undefined)[]) {
  const keys = storageKeys(files);
  if (!keys.length) return;
  const failed = await deps.files.delete(keys).catch(() => keys);
  if (!failed.length) return;
  deps.logger.warn({ count: failed.length }, 'Could not delete stored files; queued to retry');
  await queueFileDeletions(failed).catch((err: Error) => {
    deps.logger.error({ err: err.message, count: failed.length }, 'Could not queue file deletions');
  });
}

async function queueFileDeletions(keys: string[], attempts = 0) {
  const nextAt = new Date(Date.now() + 3600_000 * 2 ** Math.min(attempts, 6));
  const rows = keys.map((key) => {
    const row = new Parse.Object('FileDeletion');
    row.set({ key, attempts, nextAt });
    row.setACL(new Parse.ACL());
    return row;
  });
  await Parse.Object.saveAll(rows, master);
}

/** Tries queued file deletions again, backing off; gives up after 10 tries (worker job). */
export async function retryFileDeletions(
  Parse: ParseSdk,
  deps: CloudDeps,
  now = new Date(),
): Promise<number> {
  const due = await new Parse.Query('FileDeletion')
    .lessThanOrEqualTo('nextAt', now)
    .limit(1000)
    .find(master);
  if (!due.length) return 0;
  const failed = new Set(
    await deps.files
      .delete(due.map((row) => row.get('key') as string))
      .catch(() => due.map((row) => row.get('key') as string)),
  );
  for (const row of due) {
    const attempts = ((row.get('attempts') as number | undefined) ?? 0) + 1;
    if (!failed.has(row.get('key') as string) || attempts >= 10) {
      if (failed.has(row.get('key') as string)) {
        deps.logger.error({ attempts }, 'Gave up deleting a stored file');
      }
      await row.destroy(master);
    } else {
      row.set({
        attempts,
        nextAt: new Date(now.getTime() + 3600_000 * 2 ** Math.min(attempts, 6)),
      });
      await row.save(null, master);
    }
  }
  return due.length - failed.size;
}

/**
 * Takes a pending upload for an object. Refuses an upload that belongs to
 * someone else, another trip or another purpose, or was already used.
 */
export async function claimUpload(
  Parse: ParseSdk,
  input: {
    uploadId: string;
    user: ParseUser;
    tripId: string;
    purposes: readonly UploadPurpose[];
    claimedBy?: { className: string; objectId?: string };
  },
): Promise<StoredFile> {
  const upload = await new Parse.Query('Upload').get(input.uploadId, master).catch(() => null);
  const refuse = () => forbidden('That upload cannot be used here.');
  if (!upload) throw refuse();
  if ((upload.get('uploader') as ParseUser).id !== input.user.id) throw refuse();
  if ((upload.get('trip') as ParseObject).id !== input.tripId) throw refuse();
  if (!input.purposes.includes(upload.get('purpose') as UploadPurpose)) throw refuse();
  if (upload.get('status') !== 'pending') throw refuse();
  upload.set({
    status: 'claimed',
    claimedAt: new Date(),
    ...(input.claimedBy ? { claimedBy: input.claimedBy } : {}),
  });
  // Two claims at once both saw `pending` and put the same file on two objects;
  // deleting one then broke the other. The count is atomic: only the first wins (S50).
  upload.increment('claims');
  await upload.save(null, master);
  if ((upload.get('claims') as number) > 1) throw refuse();
  return upload.get('file') as StoredFile;
}

export interface FileUrl {
  url: string;
  contentType: string;
  width?: number;
  height?: number;
  dominant?: string;
  name?: string;
  /** The named place the file fills (a scene set's plate). */
  slot?: string;
  size: number;
}

const fileUrlsInput = z.strictObject({
  className: z.string().regex(/^[A-Za-z]{1,40}$/),
  ids: z.array(objectIdSchema).min(1).max(100),
  variant: z.enum(fileVariants).default('thumb'),
  /** Ask the browser to save the file under its name instead of showing it. */
  download: z.boolean().default(false),
});

export function registerFiles(Parse: ParseSdk, deps: CloudDeps) {
  // Trip and TripMember keep theirs in step in their own beforeSave (trips/guards.ts).
  for (const className of ['Photo', 'Document', 'Message', 'Receipt']) {
    Parse.Cloud.beforeSave(className, (request) => syncFileInfo(request.object, className));
  }

  Parse.Cloud.define('fileUrls', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(fileUrlsInput, request.params);
    const field = fileFields.get(input.className);
    if (!field) throw forbidden('No files there.');
    const shared = sharedPrefixes.get(input.className);
    const tripField = input.className === 'Trip' || shared ? [] : ['trip'];
    // The caller's own session: Parse returns only the objects their ACLs allow.
    const visible = await new Parse.Query(input.className)
      .containedIn('objectId', [...new Set(input.ids)])
      .select('objectId', ...tripField)
      .limit(100)
      .find({ sessionToken: user.getSessionToken() ?? '' });
    // Their files, which only the server reads (the field is protected from clients).
    const objects = visible.length
      ? await new Parse.Query(input.className)
          .containedIn(
            'objectId',
            visible.map((o) => o.id!),
          )
          .select(field, ...tripField)
          .limit(100)
          .find(master)
      : [];

    const expiresAt = urlExpiry();
    const files: Record<string, FileUrl[]> = {};
    for (const object of objects) {
      // Defence in depth: only keys stored under the object's own trip (or
      // its class's shared prefix) are signed.
      const tripId =
        input.className === 'Trip'
          ? object.id
          : (object.get('trip') as ParseObject | undefined)?.id;
      const prefix = shared ?? (tripId ? `trips/${tripId}/` : null);
      files[object.id!] = await Promise.all(
        storedFilesOf(object, field)
          .map((file) => ({ file, ...variantKey(file, input.variant) }))
          // The key that is signed, whichever variant it is.
          .filter(({ key }) => prefix && key.startsWith(prefix))
          .map(async ({ file, key, type }) => {
            return {
              url: await deps.files.signedUrl(key, {
                expiresAt,
                ...(input.download ? { download: downloadName(file.name, type) } : {}),
              }),
              contentType: type,
              size:
                input.variant === 'original' && file.originalSize ? file.originalSize : file.size,
              ...(file.width ? { width: file.width, height: file.height } : {}),
              ...(file.dominant ? { dominant: file.dominant } : {}),
              ...(file.name ? { name: file.name } : {}),
              ...(file.slot ? { slot: file.slot } : {}),
            };
          }),
      );
    }
    return { files, expiresAt: expiresAt.toISOString() };
  });
}

/** Pending uploads nobody claimed within a day are deleted with their files (worker job). */
export async function purgeAbandonedUploads(
  Parse: ParseSdk,
  deps: CloudDeps,
  now = new Date(),
): Promise<number> {
  const cutoff = new Date(now.getTime() - 24 * 3600_000);
  const stale = await new Parse.Query('Upload')
    .equalTo('status', 'pending')
    .lessThan('createdAt', cutoff)
    .limit(500)
    .find(master);
  await deleteStoredFiles(
    deps,
    stale.map((u) => u.get('file') as StoredFile),
  );
  await Parse.Object.destroyAll(stale, master);
  return stale.length;
}
