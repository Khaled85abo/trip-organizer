'use client';

import { utcToZonedDate, type FileVariant, type GeoPoint } from '@trip-organizer/shared';
import type { FileUrl } from '@/lib/files/urls';
import { stepWeather, type TripWeatherAnswer } from '@/lib/weather/stepWeather';
import {
  addDays,
  isDocumentSoon,
  keepDocument,
  WEATHER_DAYS_AHEAD,
  type KeptDocument,
  type KeptDocumentTimeline,
} from './keep';

/**
 * The files the phone keeps for a trip without a connection
 * (docs/plans/offline.md, step 4): the trip's cover photo, the painted
 * weather plates its next days' steps show, and the files of the documents
 * it keeps (D3: theirs and the group's, from 48 hours before their step, or
 * pinned for the whole window). Files are private and their links expire,
 * so the bytes are fetched while online into a cache under a stable name
 * (class, object, variant, position), and `useFileUrls` falls back to them
 * when the link cannot be had. Nothing else is kept: no photos, no avatars.
 */

/** The cache of kept files: the same name in public/sw.js (`FILES`), which serves them offline. */
export const FILES_CACHE = 'kept-files';
const PREFIX = '/__kept-file/';

/**
 * The only types kept. The copies are served from the app's own origin, so
 * nothing that could run there: pictures and PDFs, which is all a document,
 * a cover or a plate may be (packages/shared/src/uploads.ts).
 */
const SAFE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'application/pdf',
]);

export type KeptFileClass = 'Trip' | 'SceneSet' | 'Document';

/** An object's files of one variant; for a scene set, only the plates named. */
export interface KeptFileRef {
  className: KeptFileClass;
  id: string;
  variant: FileVariant;
  slots?: string[];
}

export interface FilesTimeline extends KeptDocumentTimeline {
  trip: {
    id: string;
    timeZone: string;
    cover: unknown;
    sceneSetId: string | null;
    destinationGeo: GeoPoint | null;
  };
  activities: {
    id: string;
    startAt: string;
    endAt: string | null;
    allDay?: boolean;
    location?: { geo?: GeoPoint | null } | null;
  }[];
}

export interface FilesDocument extends KeptDocument {
  file: unknown;
}

/** Which files a trip in its window needs now. */
export function filesToKeep(
  timeline: FilesTimeline,
  documents: FilesDocument[],
  weather: TripWeatherAnswer | undefined,
  pinned: ReadonlySet<string>,
  now: Date = new Date(),
  /** Over the storage budget (step 7): only documents needed in the next 48 hours. */
  tight = false,
): KeptFileRef[] {
  const refs: KeptFileRef[] = [];
  const { trip } = timeline;
  if (trip.cover) refs.push({ className: 'Trip', id: trip.id, variant: 'full' });
  if (trip.sceneSetId && weather) {
    // The plates the steps of today and the next days show, as My Trip picks them.
    const today = utcToZonedDate(now, trip.timeZone);
    const last = addDays(today, WEATHER_DAYS_AHEAD);
    const slots = new Set<string>();
    for (const step of timeline.activities) {
      const startDay = utcToZonedDate(new Date(step.startAt), trip.timeZone);
      const endDay = utcToZonedDate(new Date(step.endAt ?? step.startAt), trip.timeZone);
      if (endDay < today || startDay > last) continue;
      const shown = stepWeather(
        weather,
        {
          startAt: step.startAt,
          endAt: step.endAt,
          allDay: step.allDay ?? false,
          geo: step.location?.geo ?? null,
        },
        trip.destinationGeo,
        trip.timeZone,
        now,
      );
      if (shown) slots.add(shown.state.plate);
    }
    if (slots.size) {
      refs.push({ className: 'SceneSet', id: trip.sceneSetId, variant: 'full', slots: [...slots] });
    }
  }
  for (const doc of documents) {
    const keep = tight
      ? isDocumentSoon(doc, timeline, now)
      : keepDocument(doc, timeline, now, pinned);
    if (doc.file && keep) {
      refs.push({ className: 'Document', id: doc.id, variant: 'full' });
    }
  }
  return refs;
}

const keyOf = (ref: KeptFileRef, index: number) =>
  `${PREFIX}${ref.className}/${ref.id}/${ref.variant}/${index}`;
const prefixOf = (className: string, id: string, variant: FileVariant) =>
  `${PREFIX}${className}/${id}/${variant}/`;
/** The stored object behind a signed link: its path, which stays while the file does. */
const sourceOf = (url: string) => new URL(url).pathname;

/** Signed links for some objects' files, as `fileUrls` answers. */
export type FileUrlsFetcher = (
  className: string,
  ids: string[],
  variant: FileVariant,
) => Promise<Record<string, FileUrl[]>>;

/**
 * Keeps exactly these files: fetches the missing and the changed, drops the
 * rest. A group whose links cannot be had (offline, refused) keeps what it
 * had. Answers how many files and bytes are kept.
 */
export async function keepFiles(
  refs: KeptFileRef[],
  fetchUrls: FileUrlsFetcher,
): Promise<{ files: number; bytes: number }> {
  if (typeof caches === 'undefined') return { files: 0, bytes: 0 };
  const cache = await caches.open(FILES_CACHE);
  const existing = (await cache.keys()).map((request) => new URL(request.url).pathname);
  const wanted = new Set<string>();

  const groups = new Map<string, KeptFileRef[]>();
  for (const ref of refs) {
    const group = `${ref.className}|${ref.variant}`;
    groups.set(group, [...(groups.get(group) ?? []), ref]);
  }
  for (const list of groups.values()) {
    const { className, variant } = list[0]!;
    const answer = await fetchUrls(
      className,
      list.map((r) => r.id),
      variant,
    ).catch(() => null);
    for (const ref of list) {
      const files = answer?.[ref.id];
      if (!files) {
        // No answer: what is kept for it stays until the next time.
        const prefix = prefixOf(ref.className, ref.id, ref.variant);
        for (const key of existing) if (key.startsWith(prefix)) wanted.add(key);
        continue;
      }
      for (const [index, file] of files.entries()) {
        if (ref.slots && !ref.slots.includes(file.slot ?? '')) continue;
        if (!SAFE_TYPES.has(file.contentType)) continue;
        const key = keyOf(ref, index);
        wanted.add(key);
        const source = sourceOf(file.url);
        if ((await cache.match(key))?.headers.get('x-kept-source') === source) continue;
        await keepOne(cache, key, file, source).catch(() => undefined);
      }
    }
  }

  let bytes = 0;
  let count = 0;
  for (const key of existing) if (!wanted.has(key)) await cache.delete(key);
  for (const key of wanted) {
    const response = await cache.match(key);
    if (!response) continue;
    count += 1;
    bytes += Number(response.headers.get('x-kept-size') ?? 0);
  }
  return { files: count, bytes };
}

async function keepOne(cache: Cache, key: string, file: FileUrl, source: string) {
  const response = await fetch(file.url, { mode: 'cors', credentials: 'omit', cache: 'no-store' });
  if (!response.ok) return;
  const type = (response.headers.get('content-type') ?? '').split(';')[0]!.trim();
  if (!SAFE_TYPES.has(type)) return;
  const body = await response.blob();
  const { url: _url, ...meta } = file;
  const headers = new Headers({
    'content-type': type,
    'x-content-type-options': 'nosniff',
    'x-kept-source': source,
    'x-kept-size': String(body.size),
    'x-kept-at': new Date().toISOString(),
    'x-kept-meta': encodeURIComponent(JSON.stringify(meta)),
  });
  // As the file server does: a PDF needs the browser's viewer; a picture is inert anyway.
  if (type !== 'application/pdf')
    headers.set('content-security-policy', "default-src 'none'; sandbox");
  await cache.put(key, new Response(body, { status: 200, headers }));
}

const objectUrls = new Map<string, string>();

/**
 * The kept files of an object, like `fileUrls` answers them, or null when
 * none is kept. Their address is the worker's own path for them when a
 * worker serves the page (a document then opens in the app's viewer frame),
 * else a blob (development).
 */
export async function keptFileUrls(
  className: string,
  id: string,
  variant: FileVariant,
): Promise<FileUrl[] | null> {
  if (typeof caches === 'undefined') return null;
  const cache = await caches.open(FILES_CACHE);
  const prefix = prefixOf(className, id, variant);
  const keys = (await cache.keys())
    .map((request) => new URL(request.url).pathname)
    .filter((path) => path.startsWith(prefix))
    .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)));
  if (!keys.length) return null;
  const served = typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller);
  const files: FileUrl[] = [];
  for (const key of keys) {
    const response = await cache.match(key);
    if (!response) continue;
    let meta: Omit<FileUrl, 'url'>;
    try {
      meta = JSON.parse(decodeURIComponent(response.headers.get('x-kept-meta') ?? '')) as Omit<
        FileUrl,
        'url'
      >;
    } catch {
      continue;
    }
    let url = key;
    if (!served) {
      url = objectUrls.get(key) ?? URL.createObjectURL(await response.blob());
      objectUrls.set(key, url);
    }
    files.push({ ...meta, url });
  }
  return files.length ? files : null;
}

/** Forgets every kept file (sign-out). */
export async function forgetKeptFiles(): Promise<void> {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url);
  objectUrls.clear();
  if (typeof caches !== 'undefined') await caches.delete(FILES_CACHE).catch(() => false);
}
