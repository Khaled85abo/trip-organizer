import { objectIdSchema, saveDocumentInputSchema, type StoredFile } from '@trip-organizer/shared';
import { z } from 'zod';
import { claimUpload, deleteStoredFiles } from '../files/files';
import {
  master,
  memberPrivateAcl,
  objectAccess,
  requireUser,
  tripAccess,
  tripAcl,
  type ParseObject,
  type ParseUser,
  type TripAccess,
} from '../context';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';
import { activityOfTrip } from './photos';

/**
 * The documents vault (docs/04-features.md#documents-vault-p3): tickets,
 * boarding passes, vouchers, insurance, the packing list. A group document is
 * readable by every member; a personal one only by that member and the
 * organizers. Members add their own personal documents; organizers add group
 * documents and personal ones for anyone.
 */
async function memberOfTrip(Parse: ParseSdk, tripId: string, memberId: string) {
  const row = await new Parse.Query('TripMember').get(memberId, master).catch(() => null);
  if (!row || (row.get('trip') as ParseObject).id !== tripId)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Member not found.');
  return row;
}

function canManage(access: TripAccess, doc: ParseObject) {
  if (access.isOrganizer) return true;
  const own = (doc.get('tripMember') as ParseObject | undefined)?.id === access.member.id;
  const created = (doc.get('createdBy') as ParseObject).id === access.member.id;
  return own && created;
}

export function registerDocuments(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('saveDocument', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveDocumentInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);

    let doc: ParseObject;
    if (input.documentId) {
      doc = (await objectAccess(Parse, 'Document', input.documentId, user)).object;
      if ((doc.get('trip') as ParseObject).id !== input.tripId || !canManage(access, doc))
        throw forbidden('You cannot change this document.');
    } else {
      doc = new Parse.Object('Document');
      doc.set({ trip: access.trip, createdBy: access.member });
    }

    // Whose document it is. Members only ever file their own.
    const owner =
      input.memberId !== undefined
        ? await memberOfTrip(Parse, input.tripId, input.memberId)
        : input.documentId
          ? (doc.get('tripMember') as ParseObject | undefined)
          : undefined;
    if (!access.isOrganizer && owner?.id !== access.member.id)
      throw forbidden('Only organizers can add documents for the whole group or for others.');

    const activity =
      input.activityId === undefined
        ? undefined
        : await activityOfTrip(Parse, input.tripId, input.activityId);
    if (input.activityId === null) doc.unset('activity');
    else if (activity) doc.set('activity', activity);

    const previous = doc.get('file') as StoredFile | undefined;
    if (input.uploadId) {
      doc.set(
        'file',
        await claimUpload(Parse, {
          uploadId: input.uploadId,
          user,
          tripId: input.tripId,
          purposes: ['document'],
          claimedBy: { className: 'Document' },
        }),
      );
    }
    doc.set({ kind: input.kind, title: input.title });
    for (const key of ['note', 'qrPayload'] as const) {
      if (input[key]) doc.set(key, input[key]);
      else if (input[key] !== undefined) doc.unset(key);
    }
    if (!doc.get('file') && !doc.get('qrPayload')) throw forbidden('Add a file or a code.');

    if (owner) {
      doc.set('tripMember', owner);
      await owner.fetch(master);
      doc.setACL(memberPrivateAcl(Parse, input.tripId, owner.get('user') as ParseUser | undefined));
    } else {
      doc.unset('tripMember');
      doc.setACL(tripAcl(Parse, input.tripId));
    }
    await doc.save(null, master);
    if (input.uploadId && previous) await deleteStoredFiles(deps, [previous]);
    return { documentId: doc.id };
  });

  Parse.Cloud.define('deleteDocument', async (request) => {
    const user = requireUser(Parse, request.user);
    const { documentId } = parseInput(
      z.strictObject({ documentId: objectIdSchema }),
      request.params,
    );
    const access = await objectAccess(Parse, 'Document', documentId, user);
    if (!canManage(access, access.object)) throw forbidden('You cannot delete this document.');
    await access.object.destroy(master);
    await deleteStoredFiles(deps, [access.object.get('file') as StoredFile | undefined]);
    return { deleted: true };
  });
}
