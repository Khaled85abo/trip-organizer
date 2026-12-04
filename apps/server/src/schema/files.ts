import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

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
      },
      // Parse refuses indexes on internal names such as _created_at, so the purge scans by status.
      indexes: { status_1: { status: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
};
