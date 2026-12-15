import { authenticated, clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Weather scene sets (docs/plans/weather-scenes.md#5-art): the twelve
 * painted plates of one city. A set is made once by an organizer and reused
 * by any trip to the same place, so it belongs to no trip. Its plates are
 * art, not personal data: every signed-in user may read a set (the ACL is
 * public read, the CLP requires a session), which is what lets members of a
 * trip see its scenes through `fileUrls`. Only Cloud functions write it, and
 * only its maker changes it. Clients never query it directly (it is not on
 * the REST allow-list); `sceneSets` lists them for organizers.
 */
export const scenesSchema: SchemaModule = {
  definitions: [
    {
      className: 'SceneSet',
      fields: {
        name: { type: 'String', required: true },
        /** The destination it was painted for: `{ name, geo? }`, copied from the trip it was started on. */
        place: { type: 'Object' },
        /** The painted plates: `StoredFile`s with `slot` set to their `ScenePlate`. */
        plates: { type: 'Array', required: true, defaultValue: [] },
        createdBy: pointer('_User', true),
      },
      indexes: { createdBy_1: { _p_createdBy: 1 } },
      classLevelPermissions: clp({
        find: authenticated,
        count: authenticated,
        get: authenticated,
        protectedFields: { '*': ['createdBy'] },
      }),
    },
  ],
};
