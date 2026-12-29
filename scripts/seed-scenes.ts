/**
 * Gives the demo trip the temporary Stockholm scene set
 * (docs/plans/weather-scenes.md#55-until-organizers-paint-them): the twelve
 * plates from `npm run weather:plates -w @trip-organizer/web`, uploaded as an
 * organizer would in Trip settings → Weather scenes. `npm run seed:trips`
 * uses it for the Aleppo and Damascus sets. Run on its own:
 *
 *   npm run seed:scenes             # the organizer's newest demo trip
 *   npm run seed:scenes -- <tripId> # a trip of the organizer's
 *
 * or at the end of `npm run seed`. Development only: it signs in with
 * `devSignIn`, which exists only in development, on this computer.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scenePlates } from '@trip-organizer/shared';
import { assertLocalServer } from './local-only';

const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
assertLocalServer(PARSE);
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A scene set the seeds put on trips: its name, and the folder of its twelve plates. */
export interface SceneSource {
  name: string;
  dir: string;
}
export const sceneSources = {
  stockholm: {
    name: 'Stockholm (temporary)',
    dir: join(ROOT, 'apps/web/public/weather/temporary'),
  },
  aleppo: { name: 'Aleppo (temporary)', dir: join(ROOT, 'scripts/scene-plates/aleppo') },
  damascus: { name: 'Damascus (temporary)', dir: join(ROOT, 'scripts/scene-plates/damascus') },
} satisfies Record<string, SceneSource>;

async function call<T>(fn: string, params: unknown, session?: string): Promise<T> {
  const res = await fetch(`${PARSE}/functions/${fn}`, {
    method: 'POST',
    headers: {
      'X-Parse-Application-Id': APP_ID,
      'Content-Type': 'application/json',
      ...(session ? { 'X-Parse-Session-Token': session } : {}),
    },
    body: JSON.stringify(params),
  });
  const json = (await res.json()) as { result?: T; error?: string };
  if (!res.ok) throw new Error(`${fn}: ${json.error ?? res.status}`);
  return json.result as T;
}

async function upload(session: string, tripId: string, file: string): Promise<string> {
  const form = new FormData();
  form.append(
    'file',
    new Blob([new Uint8Array(await readFile(file))], { type: 'image/webp' }),
    'plate.webp',
  );
  const res = await fetch(`${new URL(PARSE).origin}/uploads?tripId=${tripId}&purpose=scene`, {
    method: 'POST',
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': session },
    body: form,
  });
  const json = (await res.json()) as { uploadId?: string; error?: string };
  if (!json.uploadId) throw new Error(`Upload failed: ${json.error ?? res.status}`);
  return json.uploadId;
}

/** Uses a temporary set on the trip, making it (with its twelve plates) the first time. */
export async function seedScenes(
  session: string,
  tripId: string,
  source: SceneSource = sceneSources.stockholm,
): Promise<string> {
  const { sets } = await call<{ sets: { id: string; name: string; plates: string[] }[] }>(
    'sceneSets',
    { tripId },
    session,
  );
  const existing = sets.find((s) => s.name === source.name);
  if (existing && existing.plates.length === scenePlates.length) {
    await call('setTripSceneSet', { tripId, setId: existing.id }, session);
    return existing.id;
  }
  const setId =
    existing?.id ??
    (await call<{ setId: string }>('saveSceneSet', { tripId, name: source.name }, session)).setId;
  if (existing) await call('setTripSceneSet', { tripId, setId }, session);
  for (const plate of scenePlates) {
    if (existing?.plates.includes(plate)) continue;
    const uploadId = await upload(session, tripId, join(source.dir, `${plate}.webp`));
    await call('setScenePlate', { tripId, setId, plate, uploadId }, session);
  }
  return setId;
}

async function main() {
  const { sessionToken } = await call<{ sessionToken: string }>('devSignIn', {
    email: 'organizer@example.test',
  });
  let tripId = process.argv[2];
  if (!tripId) {
    const res = await fetch(`${PARSE}/classes/Trip?order=-createdAt&limit=50&keys=title`, {
      headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': sessionToken },
    });
    const { results } = (await res.json()) as {
      results: { objectId: string; title: { default: string } }[];
    };
    tripId = results.find((t) => t.title.default.includes('(demo)'))?.objectId ?? '';
    if (!tripId) throw new Error('No demo trip: run npm run seed first, or pass a trip id.');
  }
  const setId = await seedScenes(sessionToken, tripId);
  console.log(`"${sceneSources.stockholm.name}" (${setId}) is on trip ${tripId}.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
