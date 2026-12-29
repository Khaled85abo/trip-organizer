import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Fields that hold stored files (`StoredFile`, with storage keys) and the
 * key-free copy (`FileInfo`) clients read instead. The file fields are
 * protected in each class's CLP, so REST, includes and LiveQuery leave them
 * out; a beforeSave keeps the copy in step (docs/plans/security-review.md, S1).
 */
export const fileInfoFields = [
  { className: 'Photo', field: 'file', info: 'fileInfo' },
  { className: 'Document', field: 'file', info: 'fileInfo' },
  { className: 'Trip', field: 'coverImage', info: 'coverInfo' },
  { className: 'TripMember', field: 'avatarImage', info: 'avatarInfo' },
  { className: 'PlaceStory', field: 'image', info: 'imageInfo' },
  { className: 'Message', field: 'voice', info: 'voiceInfo' },
  { className: 'Receipt', field: 'file', info: 'fileInfo' },
] as const;

/**
 * Uploaded files (docs/06-architecture.md#files). An `Upload` records a file
 * the server has checked, re-encoded and stored, until a Cloud function claims
 * it for a photo, a document, a cover or an avatar. Master only: clients never
 * see storage keys, they get short-lived signed URLs from `fileUrls`.
 */
export const filesSchema: SchemaModule = {
  definitions: [
    {
      className: 'Upload',
      fields: {
        trip: pointer('Trip', true),
        uploader: pointer('_User', true),
        purpose: { type: 'String', required: true },
        /** The stored file (`StoredFile`): keys, type, size, dimensions. */
        file: { type: 'Object', required: true },
        status: { type: 'String', required: true },
        claimedAt: { type: 'Date' },
        /** What claimed it: `{ className, objectId }`. */
        claimedBy: { type: 'Object' },
        /** Claims counted atomically: only the first one takes the file (S50). */
        claims: { type: 'Number', defaultValue: 0 },
      },
      // Parse refuses indexes on internal names such as _created_at, so the purge scans by status.
      indexes: { status_1: { status: 1 }, uploader_1: { uploader: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      /**
       * Stored files whose deletion failed: their rows are gone, so the worker
       * tries again until storage confirms (docs/plans/security-review-2.md, S32).
       */
      className: 'FileDeletion',
      fields: {
        key: { type: 'String', required: true },
        attempts: { type: 'Number', defaultValue: 0 },
        nextAt: { type: 'Date', required: true },
      },
      indexes: { nextAt_1: { nextAt: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
};
