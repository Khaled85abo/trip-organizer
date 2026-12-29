import {
  addPhotoInputSchema,
  objectIdSchema,
  tripRoleName,
  type StoredFile,
  type UploadPurpose,
} from '@trip-organizer/shared';
import { z } from 'zod';
import { claimUpload, deleteStoredFiles } from '../files/files';
import {
  master,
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

/**
 * The photo wall (docs/04-features.md#photos-p3). Members upload, organizers
 * moderate. A hidden photo stays visible to organizers and its uploader only,
 * so the uploader can still delete it; nobody else receives it at all.
 * Uploads were re-encoded on arrival, so no photo carries EXIF or GPS.
 */
export async function activityOfTrip(Parse: ParseSdk, tripId: string, activityId?: string | null) {
  if (!activityId) return undefined;
  const activity = await new Parse.Query('Activity').get(activityId, master).catch(() => null);
  if (!activity || (activity.get('trip') as ParseObject).id !== tripId)
    throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Activity not found.');
  return activity;
}

function photoAcl(Parse: ParseSdk, tripId: string, hidden: boolean, uploaderUser?: ParseUser) {
  if (!hidden) return tripAcl(Parse, tripId);
  const acl = new Parse.ACL();
  acl.setRoleReadAccess(tripRoleName(tripId, 'organizers'), true);
  acl.setRoleWriteAccess(tripRoleName(tripId, 'organizers'), true);
  if (uploaderUser) acl.setReadAccess(uploaderUser, true);
  return acl;
}

async function uploaderUser(photo: ParseObject) {
  const member = await (photo.get('uploader') as ParseObject).fetch(master);
  return member.get('user') as ParseUser | undefined;
}

async function uploadPurpose(Parse: ParseSdk, uploadId: string) {
  const upload = await new Parse.Query('Upload').get(uploadId, master).catch(() => null);
  return upload?.get('purpose') as string | undefined;
}

/** Puts a finished upload on the trip's photo wall, as its uploader's. */
export async function createPhoto(
  Parse: ParseSdk,
  {
    access,
    user,
    uploadId,
    activity,
    caption,
    purposes = ['photo', 'video'],
  }: {
    access: Pick<TripAccess, 'trip' | 'member'>;
    user: ParseUser;
    uploadId: string;
    activity?: ParseObject;
    caption?: string;
    purposes?: UploadPurpose[];
  },
): Promise<ParseObject> {
  const tripId = access.trip.id!;
  const photo = new Parse.Object('Photo');
  const purpose = await uploadPurpose(Parse, uploadId);
  const file = await claimUpload(Parse, {
    uploadId,
    user,
    tripId,
    purposes,
    claimedBy: { className: 'Photo' },
  });
  const video = purpose === 'video';
  photo.set({
    trip: access.trip,
    uploader: access.member,
    file,
    hidden: false,
    mediaType: video ? 'video' : 'photo',
    // When it happened, for ordering memories; the upload time when the camera did not say.
    takenAt: file.takenAt ? new Date(file.takenAt) : new Date(),
    // Browsers that cannot play the original get a converted copy from the worker.
    ...(video && file.needsTranscode ? { processing: 'transcode' } : {}),
    ...(activity ? { activity } : {}),
    ...(caption ? { caption } : {}),
  });
  photo.setACL(photoAcl(Parse, tripId, false));
  await photo.save(null, master);
  return photo;
}

export function registerPhotos(Parse: ParseSdk, deps: CloudDeps) {
  Parse.Cloud.define('addPhoto', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(addPhotoInputSchema, request.params);
    const access = await tripAccess(Parse, input.tripId, user);
    const activity = await activityOfTrip(Parse, input.tripId, input.activityId);
    const photo = await createPhoto(Parse, {
      access,
      user,
      uploadId: input.uploadId,
      activity,
      caption: input.caption,
    });
    return { photoId: photo.id };
  });

  Parse.Cloud.define('updatePhoto', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(
      z.strictObject({ photoId: objectIdSchema, caption: z.string().trim().max(280) }),
      request.params,
    );
    const { object: photo, member } = await objectAccess(Parse, 'Photo', input.photoId, user);
    if ((photo.get('uploader') as ParseObject).id !== member.id)
      throw forbidden('Only the person who added a photo can change its caption.');
    if (input.caption) photo.set('caption', input.caption);
    else photo.unset('caption');
    await photo.save(null, master);
    return { photoId: photo.id };
  });

  Parse.Cloud.define('setPhotoHidden', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(
      z.strictObject({ photoId: objectIdSchema, hidden: z.boolean() }),
      request.params,
    );
    const {
      object: photo,
      isOrganizer,
      trip,
    } = await objectAccess(Parse, 'Photo', input.photoId, user);
    if (!isOrganizer) throw forbidden('Only organizers can hide photos.');
    photo.set('hidden', input.hidden);
    photo.setACL(photoAcl(Parse, trip.id!, input.hidden, await uploaderUser(photo)));
    await photo.save(null, master);
    return { hidden: input.hidden };
  });

  Parse.Cloud.define('deletePhoto', async (request) => {
    const user = requireUser(Parse, request.user);
    const { photoId } = parseInput(z.strictObject({ photoId: objectIdSchema }), request.params);
    const {
      object: photo,
      member,
      isOrganizer,
    } = await objectAccess(Parse, 'Photo', photoId, user);
    if (!isOrganizer && (photo.get('uploader') as ParseObject).id !== member.id)
      throw forbidden('Only the person who added a photo or an organizer can delete it.');
    await photo.destroy(master);
    await deleteStoredFiles(deps, [photo.get('file') as StoredFile]);
    return { deleted: true };
  });
}
