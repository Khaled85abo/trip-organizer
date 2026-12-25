import {
  deleteSceneSetInputSchema,
  distanceMeters,
  isScenePlate,
  saveSceneSetInputSchema,
  SCENE_SET_NEAR_METERS,
  scenePlates,
  sceneSetsInputSchema,
  setScenePlateInputSchema,
  setTripSceneSetInputSchema,
  type GeoPoint,
  type ScenePlate,
  type SceneSetSummary,
  type StoredFile,
} from '@trip-organizer/shared';
import { claimUpload, deleteStoredFiles, registerFileClass } from '../files/files';
import {
  assertWritable,
  findAll,
  master,
  organizerAccess,
  requireUser,
  type ParseObject,
  type ParseUser,
} from '../context';
import { forbidden, parseInput } from '../errors';
import type { CloudDeps, ParseSdk } from '../types';

/**
 * Weather scene sets (docs/plans/weather-scenes.md#5-art): twelve painted
 * plates of a city, one per kind of weather and light, that My Trip shows
 * behind the Journey. An organizer starts a set from a trip's settings for its
 * destination and paints (uploads) its plates; any organizer whose trip goes
 * to the same place can then use it as it is. Only the organizer who started
 * a set changes it, and a set still shown on a trip cannot be deleted.
 *
 * Plates are stored under `scenes/` (they belong to no trip) and read through
 * `fileUrls` like any file, by anyone signed in (see schema/scenes.ts).
 */
const PREFIX = 'scenes/';

export type StoredPlate = StoredFile & { slot: ScenePlate };

/** Every stored entry of a set, valid or not, so a write can clear a slot completely. */
function entriesOf(set: ParseObject): StoredPlate[] {
  return ((set.get('plates') as StoredPlate[] | undefined) ?? []).filter(
    (p) => typeof p?.key === 'string',
  );
}

/**
 * A set's plates, one per slot, in the order organizers see them. Two
 * uploads to the same slot at the same moment can leave two entries: the
 * later one counts, and the next change to that slot clears both.
 */
export function platesOf(set: ParseObject): StoredPlate[] {
  const bySlot = new Map<ScenePlate, StoredPlate>();
  for (const plate of entriesOf(set)) if (isScenePlate(plate.slot)) bySlot.set(plate.slot, plate);
  return scenePlates.flatMap((slot) => bySlot.get(slot) ?? []);
}

async function loadSet(Parse: ParseSdk, setId: string): Promise<ParseObject> {
  const set = await new Parse.Query('SceneSet').get(setId, master).catch(() => null);
  if (!set) throw new Parse.Error(Parse.Error.OBJECT_NOT_FOUND, 'Scene set not found.');
  return set;
}

/** A set the caller started: only they change it. */
async function ownSet(Parse: ParseSdk, setId: string, user: ParseUser): Promise<ParseObject> {
  const set = await loadSet(Parse, setId);
  if ((set.get('createdBy') as ParseUser | undefined)?.id !== user.id) {
    throw forbidden('Only the organizer who started this scene set can change it.');
  }
  return set;
}

type Destination = { name?: string; geo?: GeoPoint } | undefined;

const sameName = (a?: string, b?: string) =>
  Boolean(a && b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase());

function summarize(
  set: ParseObject,
  user: ParseUser,
  destination: Destination,
  tripsUsing: Map<string, number>,
): SceneSetSummary {
  const place = set.get('place') as Destination;
  const meters = destination?.geo && place?.geo ? distanceMeters(destination.geo, place.geo) : null;
  // Without positions, a set painted for a place of the same name still counts as near.
  const near =
    meters === null ? sameName(place?.name, destination?.name) : meters <= SCENE_SET_NEAR_METERS;
  const mine = (set.get('createdBy') as ParseUser | undefined)?.id === user.id;
  // Where another organizer's far-away set was painted, how far, and how many
  // trips use it, would tell where their trip is going (S44).
  const told = mine || near;
  return {
    id: set.id!,
    name: set.get('name') as string,
    place: told ? (place?.name ?? null) : null,
    distanceKm: told && meters !== null ? Math.round(meters / 100) / 10 : null,
    near,
    plates: platesOf(set).map((p) => p.slot),
    mine,
    trips: told ? (tripsUsing.get(set.id!) ?? 0) : null,
  };
}

export function registerScenes(Parse: ParseSdk, deps: CloudDeps) {
  registerFileClass('SceneSet', 'plates', { sharedPrefix: PREFIX });

  /**
   * The sets an organizer can choose from for a trip: those near its
   * destination first (closest first), then the rest by name.
   */
  Parse.Cloud.define('sceneSets', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(sceneSetsInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    const destination = trip.get('destination') as Destination;
    const [sets, using] = await Promise.all([
      new Parse.Query('SceneSet').limit(500).find(master),
      new Parse.Query('Trip').exists('sceneSet').select('sceneSet').limit(10_000).find(master),
    ]);
    const tripsUsing = new Map<string, number>();
    for (const t of using) {
      const id = (t.get('sceneSet') as ParseObject).id!;
      tripsUsing.set(id, (tripsUsing.get(id) ?? 0) + 1);
    }
    const summaries = sets
      .map((set) => summarize(set, user, destination, tripsUsing))
      .sort((a, b) =>
        a.near !== b.near
          ? a.near
            ? -1
            : 1
          : a.near && a.distanceKm !== null && b.distanceKm !== null
            ? a.distanceKm - b.distanceKm
            : a.name.localeCompare(b.name),
      );
    const current = (trip.get('sceneSet') as ParseObject | undefined)?.id ?? null;
    return { current: summaries.some((s) => s.id === current) ? current : null, sets: summaries };
  });

  /**
   * Starts a set for the trip's destination and uses it on the trip, or
   * renames a set the caller started.
   */
  Parse.Cloud.define('saveSceneSet', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(saveSceneSetInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    if (input.setId) {
      const set = await ownSet(Parse, input.setId, user);
      set.set('name', input.name);
      await set.save(null, master);
      return { setId: set.id };
    }
    const destination = trip.get('destination') as Destination;
    const set = new Parse.Object('SceneSet');
    set.set({
      name: input.name,
      plates: [],
      createdBy: user,
      ...(destination?.name
        ? {
            place: {
              name: destination.name,
              ...(destination.geo ? { geo: destination.geo } : {}),
            },
          }
        : {}),
    });
    const acl = new Parse.ACL();
    acl.setPublicReadAccess(true);
    set.setACL(acl);
    await set.save(null, master);
    trip.set('sceneSet', set);
    await trip.save(null, master);
    return { setId: set.id };
  });

  /**
   * Puts an uploaded painting in one of the twelve places of a set the
   * caller started, or empties the place. The upload is made from one of the
   * caller's trips (uploads always are), which is why the trip is named.
   */
  Parse.Cloud.define('setScenePlate', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(setScenePlateInputSchema, request.params);
    await organizerAccess(Parse, input.tripId, user);
    const set = await ownSet(Parse, input.setId, user);
    const replaced = entriesOf(set).filter((p) => p.slot === input.plate);

    let added: StoredPlate | null = null;
    if (input.uploadId) {
      const file = await claimUpload(Parse, {
        uploadId: input.uploadId,
        user,
        tripId: input.tripId,
        purposes: ['scene'],
        claimedBy: { className: 'SceneSet', objectId: set.id },
      });
      if (!file.key.startsWith(PREFIX)) throw forbidden('That upload cannot be used here.');
      added = { ...file, slot: input.plate };
    }
    // Atomic array operations, so uploads to other places of the same set at
    // the same moment are never lost.
    if (replaced.length) {
      set.removeAll('plates', replaced);
      await set.save(null, master);
    }
    if (added) {
      set.add('plates', added);
      await set.save(null, master);
    }
    await deleteStoredFiles(deps, replaced);
    await set.fetch(master);
    return { plates: platesOf(set).map((p) => p.slot) };
  });

  /** The set the trip's My Trip shows, or none (the cover photo with the weather on top). */
  Parse.Cloud.define('setTripSceneSet', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(setTripSceneSetInputSchema, request.params);
    const { trip } = await organizerAccess(Parse, input.tripId, user);
    assertWritable(trip);
    if (input.setId) trip.set('sceneSet', await loadSet(Parse, input.setId));
    else trip.unset('sceneSet');
    await trip.save(null, master);
    return { setId: input.setId };
  });

  /**
   * Deletes a set the caller started, with its paintings. Trips that show it go
   * back to their cover photo: another organizer choosing a set used to stop its
   * maker from ever deleting it (S44).
   */
  Parse.Cloud.define('deleteSceneSet', async (request) => {
    const user = requireUser(Parse, request.user);
    const input = parseInput(deleteSceneSetInputSchema, request.params);
    const set = await ownSet(Parse, input.setId, user);
    const using = await findAll(new Parse.Query('Trip').equalTo('sceneSet', set));
    for (const trip of using) trip.unset('sceneSet');
    if (using.length) await Parse.Object.saveAll(using, master);
    const files = entriesOf(set);
    await set.destroy(master);
    await deleteStoredFiles(deps, files);
    return { deleted: true };
  });
}
