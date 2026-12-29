import { pointer, readOnly } from './fields';
import type { SchemaModule } from './modules';

/** Readable through the ACL, written by Cloud Code; storage keys stay on the server. */
const withFile = { ...readOnly, protectedFields: { '*': ['file'] } };

/**
 * Photos and the documents vault (docs/07-data-model.md#content-money--memories).
 * Both hold a `StoredFile` in `file`; members read them through queries (the
 * ACL decides who), get the bytes through signed URLs from `fileUrls`, and
 * change them only through Cloud functions.
 */
export const mediaSchema: SchemaModule = {
  definitions: [
    {
      className: 'Photo',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity'),
        uploader: pointer('TripMember', true),
        file: { type: 'Object', required: true },
        /** The file without its storage keys: what clients read (`file` is protected). */
        fileInfo: { type: 'Object' },
        caption: { type: 'String' },
        /** Hidden by an organizer: only organizers and the uploader still see it. */
        hidden: { type: 'Boolean', defaultValue: false },
        /** `photo` or `video`: both live on the wall. */
        mediaType: { type: 'String', defaultValue: 'photo' },
        /** When it was taken (from the camera), else when it was added: memories in order. */
        takenAt: { type: 'Date' },
        /** `transcode` while a video waits for its playable copy; `failed` if that did not work. */
        processing: { type: 'String' },
        /** Worker bookkeeping: the transcode lease and attempts, and the last integrity check. */
        leaseUntil: { type: 'Date' },
        attempts: { type: 'Number' },
        verifiedAt: { type: 'Date' },
        shareWithFollowers: { type: 'Boolean', defaultValue: false },
        /** Members who gave it a heart: the trip book shows the ones with the most (I29). */
        hearts: { type: 'Array' },
        /** The organizers left it out of the trip book. */
        outOfBook: { type: 'Boolean' },
        /** Members who want it out of the book, because they are in it, say. Nobody learns who. */
        outOfBookFor: { type: 'Array' },
      },
      indexes: { trip_1: { _p_trip: 1 }, processing_1: { processing: 1 } },
      classLevelPermissions: {
        ...withFile,
        protectedFields: { '*': ['file', 'outOfBook', 'outOfBookFor'] },
      },
    },
    {
      className: 'Document',
      fields: {
        trip: pointer('Trip', true),
        activity: pointer('Activity'),
        /** Set for a personal document; empty means the whole group sees it. */
        tripMember: pointer('TripMember'),
        kind: { type: 'String', required: true },
        title: { type: 'String', required: true },
        note: { type: 'String' },
        file: { type: 'Object' },
        /** The file without its storage keys: what clients read (`file` is protected). */
        fileInfo: { type: 'Object' },
        qrPayload: { type: 'String' },
        createdBy: pointer('TripMember', true),
      },
      indexes: { trip_1: { _p_trip: 1 } },
      classLevelPermissions: withFile,
    },
  ],
  readable: ['Photo', 'Document'],
  live: ['Photo', 'Document'],
};
