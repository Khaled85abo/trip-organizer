import { randomUUID } from 'node:crypto';
import {
  activityIdInputSchema,
  placeStoryOptionsInputSchema,
  savePlaceStoryInputSchema,
  type ActivityLocation,
  type StoredFile,
  type TranslatableText,
} from '@trip-organizer/shared';
import {
  assertWritable,
  master,
  objectAccess,
  requireUser,
  tripAcl,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, invalid, parseInput } from '../errors';
import { deleteStoredFiles, registerFileClass, syncFileInfo } from '../files/files';
import { imageGate, imagePixels, processUpload } from '../../files/process';
import type { CloudDeps, ParseSdk } from '../types';
import { articlesNamed, articlesNear, fetchStory } from './wiki';

/**
 * Stories of places (docs/plans/shared-moments.md, section 2). An organizer
 * picks the article; the server copies its beginning, its year and its picture
 * into the trip, so members' phones never ask Wikipedia for anything.
 */
const storyOf = (Parse: ParseSdk, activity: ParseObject) =>
  new Parse.Query('PlaceStory').equalTo('activity', activity).first(master);

/** Removes a step's story with its picture. */
export async function removePlaceStory(Parse: ParseSdk, deps: CloudDeps, activity: ParseObject) {
  const story = await storyOf(Parse, activity);
  if (!story) return false;
  await story.destroy(master);
  await deleteStoredFiles(deps, [story.get('image') as StoredFile | undefined]);
  return true;
}

/** Stores a story's picture under its trip, in the sizes the app shows. */
async function storePicture(deps: CloudDeps, tripId: string, bytes: Buffer): Promise<StoredFile> {
  const done = await imageGate.run(await imagePixels(bytes), () => processUpload('cover', bytes));
  const base = `trips/${tripId}/stories/${randomUUID()}`;
  const file: StoredFile = {
    ...done.info,
    key: `${base}.${done.main.ext}`,
    ...(done.thumb ? { thumbKey: `${base}-thumb.${done.thumb.ext}` } : {}),
  };
  await deps.files.put(file.key, done.main.data, done.main.contentType);
  if (done.thumb) await deps.files.put(file.thumbKey!, done.thumb.data, done.thumb.contentType);
  return file;
}

export function registerPlaceStories(Parse: ParseSdk, deps: CloudDeps) {
  registerFileClass('PlaceStory', 'image');
  Parse.Cloud.beforeSave('PlaceStory', (request) => syncFileInfo(request.object, 'PlaceStory'));

  async function stepFor(activityId: string, user: ParseUser) {
    const {
      object: activity,
      trip,
      isOrganizer,
    } = await objectAccess(Parse, 'Activity', activityId, user);
    if (!isOrganizer) throw forbidden('Only organizers can do that.');
    assertWritable(trip);
    return { activity, trip, location: activity.get('location') as ActivityLocation | undefined };
  }

  Parse.Cloud.define('placeStoryOptions', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(placeStoryOptionsInputSchema, request.params);
    const { activity, location } = await stepFor(input.activityId, user);
    if (deps.config.PLACE_STORIES !== 'on') return { enabled: false, options: [] };
    const titles = Object.values((activity.get('title') as TranslatableText | undefined) ?? {});
    const names = [location?.name, ...titles].filter((n): n is string => typeof n === 'string');
    try {
      const options = input.query
        ? await articlesNamed(deps, input.query, input.language, location?.geo)
        : location?.geo
          ? await articlesNear(deps, location.geo, input.language, names)
          : [];
      return { enabled: true, options };
    } catch (err) {
      deps.logger.warn({ err: (err as Error).message }, 'Stories of places unavailable');
      throw invalid('STORY_UNAVAILABLE');
    }
  });

  Parse.Cloud.define('savePlaceStory', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(savePlaceStoryInputSchema, request.params);
    const { activity, trip, location } = await stepFor(input.activityId, user);
    const existing = await storyOf(Parse, activity);
    const story = existing ?? new Parse.Object('PlaceStory');
    const previous = story.get('image') as StoredFile | undefined;
    let added: StoredFile | undefined;

    if (input.wikidataId === null) {
      for (const field of ['wikidataId', 'texts', 'built', 'image', 'credit', 'incomplete'])
        story.unset(field);
    } else if (input.wikidataId !== story.get('wikidataId') || input.refresh) {
      if (deps.config.PLACE_STORIES !== 'on') throw invalid('STORY_UNAVAILABLE');
      const fetched = await fetchStory(deps, input.wikidataId).catch((err: Error) => {
        deps.logger.warn({ err: err.message }, 'Story of a place unavailable');
        return null;
      });
      if (!fetched) throw invalid('STORY_UNAVAILABLE');
      story.set({
        wikidataId: input.wikidataId,
        texts: fetched.texts,
        incomplete: fetched.incomplete,
      });
      if (fetched.built) story.set('built', fetched.built);
      else story.unset('built');
      added = fetched.picture
        ? await storePicture(deps, trip.id!, fetched.picture.bytes).catch((err: Error) => {
            // A picture nobody can open is left out; the words are the story.
            deps.logger.warn({ err: err.message }, 'Picture of a place could not be read');
            return undefined;
          })
        : undefined;
      if (added) story.set({ image: added, credit: fetched.picture!.credit });
      else for (const field of ['image', 'credit']) story.unset(field);
    }

    if (input.note) story.set('note', input.note);
    else story.unset('note');
    // Where the step is now: if it moves far away, its story stays behind.
    if (location?.geo) story.set('geo', location.geo);
    else story.unset('geo');
    if (!existing) {
      story.set({ trip, activity });
      story.setACL(tripAcl(Parse, trip.id!));
    }
    try {
      await story.save(null, master);
    } catch (err) {
      await deleteStoredFiles(deps, [added]);
      throw err;
    }
    const kept = story.get('image') as StoredFile | undefined;
    if (previous && previous.key !== kept?.key) await deleteStoredFiles(deps, [previous]);
    return { storyId: story.id };
  });

  Parse.Cloud.define('deletePlaceStory', async (request) => {
    const user = requireUser(Parse, request.user);
    const { activityId } = parseInput(activityIdInputSchema, request.params);
    const { activity } = await stepFor(activityId, user);
    return { deleted: await removePlaceStory(Parse, deps, activity) };
  });
}
