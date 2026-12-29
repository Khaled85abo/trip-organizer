/*
 * The app's service worker (docs/06-architecture.md#offline--pwa,
 * docs/plans/offline.md). Production builds only (components/pwa/PwaSetup.tsx).
 *
 * - An offline page when a page cannot load, and Next.js's hashed static
 *   files from the cache.
 * - The guide (docs/plans/guide.md, 6): public pages, kept as they are read,
 *   their pictures once seen; what helps without signal ahead of time, in the
 *   language of the page that installs the worker. Its live screens
 *   (docs/plans/guide-live-screens.md) are kept the same way.
 * - The member's screens of the trips in their window (offline plan, step 3,
 *   D1): the page says which (lib/offline/screens.ts, a `keep-screens`
 *   message); the worker fetches them ahead with the files they load, serves
 *   them network first, and its copy when the network fails or keeps the
 *   member waiting. Opened without signal at its start address, the app goes
 *   to the trip happening now, or the trip list. Copies hold what the screen
 *   showed, the session's token included; they are dropped when the trip's
 *   window closes and wiped at sign-out (`forget`, and the page deletes the
 *   cache itself).
 * - The files those trips show (step 4): the page keeps them
 *   (lib/offline/files.ts) and the worker answers their stable paths
 *   (`/__kept-file/…`), so a picture or a ticket opens without signal.
 * - The map's streets where the member looked (step 5, D4): the tiles, label
 *   fonts and tile index the trip map loads, network first, kept while a trip
 *   is in its window, least recently used out above 15 MB, all dropped when no
 *   trip is in its window and at sign-out. The page names the map's addresses
 *   in this worker's own URL (`/sw.js?tiles=…&glyphs=…`), so a worker woken by
 *   a tile request knows at once that it is one. Nothing else of the app is stored.
 * - Notifications on the phone (docs/plans/web-push.md): a push shows the
 *   bell's title and line, in the member's language, unless the app is in
 *   front (D6); a tap opens the screen it is about, on this site only. The
 *   subscription is dropped at sign-out (`forget` with `signOut`; *Clear* keeps
 *   it), and renewed when the
 *   browser replaces it (the page saves the new one when the app next opens).
 */
const VERSION = 'v17';
const SHELL = `shell-${VERSION}`;
const STATIC = `static-${VERSION}`;
const GUIDE = `guide-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
/**
 * Not versioned: a kept screen keeps the files it was rendered with, whatever
 * the worker's version. The same name in lib/offline/screens.ts.
 */
const SCREENS = 'kept-screens';
/** Kept by the page, answered here; the same name in lib/offline/files.ts. Not versioned. */
const FILES = 'kept-files';
const KEPT_FILE_PATH =
  /^\/__kept-file\/(?:Trip|SceneSet|Document)\/[A-Za-z0-9]{1,32}\/[a-z]+\/\d{1,3}$/;
const KEEP_LIST = '/__kept/list.json';
/** The map's streets where the member looked; the same name in lib/offline/mapSources.ts. Not versioned. */
const TILES = 'kept-tiles';
const MAX_TILE_BYTES = 15 * 1024 * 1024;
/** With a copy at hand, the network gets this long before the copy is shown. */
const TILE_WAIT_MS = 3_000;
const TILE_PATH = /\/\d{1,2}\/\d{1,7}\/\d{1,7}\.(?:pbf|mvt|png|webp|jpg)$/;
const OFFLINE = '/offline.html';
const MAX_STATIC = 300;
const MAX_GUIDE = 400;
const MAX_ASSETS = 200;
/** On a weak signal, the kept copy once the network has kept the member waiting this long. */
const NETWORK_WAIT_MS = 6_000;
/** A kept screen is fetched ahead again at most this often; visits refresh it anyway. */
const REFRESH_MS = 60 * 60_000;
const MAX_TRIPS = 10;
const MAX_SCREENS = 60;

// Any language's guide, as it is read.
const GUIDE_PAGE = /^\/[a-z]{2,3}(-[A-Z]{2})?\/guide(\/|$)/;
/** The app's own screens in the guide's frames. */
const GUIDE_SCREEN = /^\/[a-z]{2,3}(-[A-Z]{2})?\/guide-screen\/[a-z0-9-]+\/[a-z0-9-]+\/?$/;
/** What the guide shows beside the app's own code: its weather, its maps' streets, its trip's pictures. */
const GUIDE_PICTURE = /^\/(guide\/(map|media)|weather\/temporary)\//;
const LOCALE = /^[a-z]{2,3}(-[A-Z]{2})?$/;
const TRIP_ID = /^[A-Za-z0-9]{1,32}$/;
const TRIPS_PAGE = /^\/([a-z]{2,3}(?:-[A-Z]{2})?)\/trips$/;
const TRIP_SCREEN =
  /^\/([a-z]{2,3}(?:-[A-Z]{2})?)\/trips\/([A-Za-z0-9]{1,32})((?:\/(?:list|map|todo|emergency|documents|directory|allergy-card|today|find|packing|passport|questions|our-map|medicine|prayer|good-to-know|soundtrack|roll-call|activity\/[A-Za-z0-9]{1,32}))?)$/;
const SCREEN_SUFFIX =
  /^(?:\/(?:list|map|todo|emergency|documents|directory|allergy-card|today|find|packing|passport|questions|our-map|medicine|prayer|good-to-know|soundtrack|roll-call|activity\/[A-Za-z0-9]{1,32}))?$/;
/** The start address and a language's root: the server sends a signed-in member on to their trip. */
const LANDING = /^\/(?:[a-z]{2,3}(?:-[A-Z]{2})?)?$/;
/** Files a kept screen loads: code, styles and fonts, the icons, the map's worker. */
const KEPT_FILE = /^\/(?:_next\/static|app-icons|vendor)\//;
const FILE_REFS =
  /(?:\/_next\/)?static\/(?:chunks|css|media)\/[A-Za-z0-9_\-.~%/]+?\.(?:js|css|woff2?)|\/(?:app-icons|vendor)\/[A-Za-z0-9_\-.]+\.(?:webp|png|svg|mjs|js)/g;
/**
 * The map's addresses, from this worker's URL: the tile index (TileJSON) and
 * the label fonts' template. Only https (and http on this machine, for tests).
 */
function mapConfig(params) {
  const safe = (value) => {
    try {
      const url = new URL(value);
      const local = url.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
      return url.protocol === 'https:' || local ? url : null;
    } catch {
      return null;
    }
  };
  const tiles = safe(params.get('tiles'));
  const template = params.get('glyphs');
  const fonts = template
    ? safe(template.replace('{fontstack}', 'FONTSTACK').replace('{range}', 'RANGE'))
    : null;
  if (!tiles && !fonts) return null;
  const escaped = fonts?.pathname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    tilejson: tiles ? tiles.origin + tiles.pathname : null,
    tilesOrigin: tiles?.origin ?? null,
    glyphsOrigin: fonts?.origin ?? null,
    glyphsPath: escaped
      ? new RegExp(`^${escaped.replace('FONTSTACK', '[^/]+').replace('RANGE', '\\d+-\\d+')}$`)
      : null,
  };
}
const MAP = mapConfig(new URL(self.location.href).searchParams);

/** Which part of the map a request is, if any. */
function mapKind(url) {
  if (!MAP) return null;
  if (MAP.tilejson && url.origin + url.pathname === MAP.tilejson) return 'tilejson';
  if (url.origin === MAP.tilesOrigin && TILE_PATH.test(url.pathname)) return 'tile';
  if (url.origin === MAP.glyphsOrigin && MAP.glyphsPath?.test(url.pathname)) return 'glyph';
  return null;
}

/** The guide's pages kept ahead of time: the way in, and what a member may need without signal. */
const GUIDE_AHEAD = [
  '',
  '/member',
  '/member/my-trip',
  '/member/map',
  '/member/offline',
  '/member/help',
  '/member/safety',
  '/member/allergy-card',
  '/group-guide/help',
];
/** The app's own screens those pages show, by view: `npm run guide:check` keeps the list in step. */
const GUIDE_SCREENS_AHEAD = [
  'journey/day-card',
  'journey/journey-morning',
  'journey/weather-hours',
  'activity/sit-out',
  'journey/simple-view',
  'today/today-picture',
  'map/map-morning',
  'find/find-compass',
  'journey/offline-notice',
  'allergy-card/allergy-card',
  'activity/meal-check',
  'map/help-sheet',
  'map/help-sharing',
  'map/guide-map-help',
  'emergency/emergency',
  'journey/safety-question',
  'our-map/our-map',
  'activity/easy-read',
];
/** The icons in them, which only their code names, in both sizes (e2e/tests/guide.spec.ts keeps the list in step). */
const GUIDE_ICONS_AHEAD = [
  'allergies',
  'confirmed',
  'map',
  'menu',
  'my-trip',
  'notifications',
  'profile',
  'schedule',
  'settings',
  'support',
  'travel-info',
].flatMap((name) => [`/app-icons/${name}.webp`, `/app-icons/${name}-96.webp`]);
/** The trip's pictures a live screen names: beside the app's own files (`FILE_REFS`). */
const GUIDE_MEDIA_REFS = /\/guide\/media\/[A-Za-z0-9_-]+\.webp/g;

/** The language of the page that installs this worker, from its address. */
async function openLocale() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    const first = new URL(client.url).pathname.split('/')[1];
    if (LOCALE.test(first)) return first;
  }
  return 'en';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll([OFFLINE, '/icons/icon-192.png']);
      // A page of the guide that fails does not stop the install.
      const guide = await caches.open(GUIDE);
      const locale = await openLocale();
      await Promise.all(
        GUIDE_AHEAD.map((page) => guide.add(`/${locale}/guide${page}`).catch(() => {})),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  const current = [SHELL, STATIC, GUIDE, ASSETS, SCREENS, FILES, TILES];
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !current.includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

const offlinePage = () => caches.match(OFFLINE);
const pathOf = (url) => new URL(url, self.location.origin).pathname.replace(/\/+$/, '') || '/';

async function fromCacheFirst(request) {
  // Any cache: the offline page's icon is precached with the page, kept screens keep their files.
  const hit = await caches.match(request);
  if (hit) return hit;
  const cache = await caches.open(STATIC);
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    // Old builds' files go first once the cache is full.
    await trim(cache, MAX_STATIC);
  }
  return response;
}

/** Icons and the map's worker keep their names across versions: the network first, a copy offline. */
async function freshOrKept(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(ASSETS);
      await cache.put(request, response.clone());
      await trim(cache, MAX_ASSETS);
    }
    return response;
  } catch {
    // The map's worker is asked for with its version (`?v=`), kept without it.
    return (await caches.match(request, { ignoreSearch: true })) ?? Response.error();
  }
}

/**
 * What a live screen shows beside the app's code (its streets, the trip's
 * pictures): the kept copy at once, refreshed in the background, since a new
 * recording may keep a file's name (npm run guide:record).
 */
async function guidePicture(event) {
  const cache = await caches.open(GUIDE);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok) {
        await cache.put(event.request, response.clone());
        await trim(cache, MAX_GUIDE);
      }
      return response;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(fresh);
    return hit;
  }
  return (await fresh) ?? Response.error();
}

/**
 * A guide page: the network first, so it is current; the kept copy without
 * signal. A live screen without a copy fails, so the guide's frame can say in
 * words what it would show, instead of showing the offline page in a phone.
 */
async function guidePage(request, otherwise = offlinePage) {
  const cache = await caches.open(GUIDE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      await trim(cache, MAX_GUIDE);
    }
    return response;
  } catch {
    return (await cache.match(request)) ?? (await otherwise());
  }
}

/**
 * The guide pages a member may need on the way, whole: with their live screens
 * and every file but the maps' streets (0.9 MB for a drawing: they show plain
 * land, as the app's own map does where nobody looked). About 1 MB, so only
 * with a trip that is near (`keepScreens`), not for everyone who opens the
 * site; what is kept already stays as it is.
 */
async function keepGuide(locale, gen) {
  const cache = await caches.open(GUIDE);
  const done = `/__kept/guide-${locale}`;
  if (await cache.match(done)) return;
  const paths = [
    ...GUIDE_AHEAD.map((page) => `/${locale}/guide${page}`),
    ...GUIDE_SCREENS_AHEAD.map((screen) => `/${locale}/guide-screen/${screen}`),
  ];
  const keepPicture = async (picture) => {
    if (await cache.match(picture)) return;
    const response = (await caches.match(picture)) ?? (await fetch(picture).catch(() => null));
    if (response?.ok) await cache.put(picture, response);
  };
  const seen = new Set();
  for (const path of paths) {
    if (gen !== generation) return;
    let page = await cache.match(path);
    if (!page) {
      try {
        page = await fetch(path);
      } catch {
        return; // Offline: the next list tries again.
      }
      if (!keepable(page)) continue;
      await cache.put(path, page.clone());
    }
    const html = await page.text();
    await keepFiles(cache, html, gen, seen);
    for (const [picture] of html.matchAll(GUIDE_MEDIA_REFS)) await keepPicture(picture);
  }
  for (const icon of GUIDE_ICONS_AHEAD) await keepPicture(icon);
  if (gen === generation) await cache.put(done, new Response(''));
}

// ——— Kept screens ———————————————————————————————————————————————

/** Bumped by `forget`: work begun before a sign-out stores nothing after it. */
let generation = 0;
/** The page's last list, read from the cache once; null when there is none. */
let list;

async function keepList() {
  if (list !== undefined) return list;
  const hit = await (await caches.open(SCREENS)).match(KEEP_LIST);
  list = hit ? await hit.json().catch(() => null) : null;
  return list;
}

/** The page's message, checked: it decides only which of its own screens to keep. */
function validList(message) {
  if (!message || typeof message.locale !== 'string' || !LOCALE.test(message.locale)) return null;
  if (!Array.isArray(message.trips)) return null;
  const instant = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
  const trips = message.trips
    .filter(
      (t) =>
        t &&
        typeof t.id === 'string' &&
        TRIP_ID.test(t.id) &&
        instant(t.start) &&
        instant(t.end) &&
        instant(t.until) &&
        Array.isArray(t.screens),
    )
    .slice(0, MAX_TRIPS)
    .map((t) => ({
      id: t.id,
      start: t.start,
      end: t.end,
      until: t.until,
      screens: t.screens
        .filter((s) => typeof s === 'string' && SCREEN_SUFFIX.test(s))
        .slice(0, MAX_SCREENS),
    }));
  return { locale: message.locale, trips };
}

const liveTrips = (kept, now = Date.now()) =>
  kept ? kept.trips.filter((t) => Date.parse(t.until) > now) : [];

/** Whether a screen is one to keep now: listed by the page, its trip's window still open. */
function allowed(kept, path) {
  if (!kept) return false;
  const trips = liveTrips(kept);
  const tripList = TRIPS_PAGE.exec(path);
  if (tripList) return tripList[1] === kept.locale && trips.length > 0;
  const screen = TRIP_SCREEN.exec(path);
  if (!screen || screen[1] !== kept.locale) return false;
  const trip = trips.find((t) => t.id === screen[2]);
  return Boolean(trip && trip.screens.includes(screen[3]));
}

/** A page worth keeping: the screen itself, not a redirect to sign-in or an error. */
const keepable = (response) =>
  response.ok &&
  response.type === 'basic' &&
  !response.redirected &&
  (response.headers.get('content-type') ?? '').startsWith('text/html');

/** The files a page or a stylesheet refers to. */
function refsIn(text) {
  const refs = new Set();
  for (const match of text.matchAll(FILE_REFS)) {
    refs.add(match[0].startsWith('static/') ? `/_next/${match[0]}` : match[0]);
  }
  return refs;
}

/** The files a kept screen needs, kept beside it so trimming the static cache cannot break it. */
async function keepFiles(cache, text, gen, seen = new Set()) {
  for (const path of refsIn(text)) {
    if (seen.has(path) || gen !== generation) continue;
    seen.add(path);
    if (await cache.match(path)) continue;
    let response = await caches.match(path);
    if (!response) {
      try {
        response = await fetch(path);
      } catch {
        continue;
      }
      if (!response.ok) continue;
    }
    // A stylesheet's fonts; the code a chunk loads on demand (the map's library, the weather's
    // live layer), which Turbopack names in it: about 1.6 MB for the whole app.
    if (/\.(css|js)$/.test(path)) await keepFiles(cache, await response.clone().text(), gen, seen);
    if (gen === generation) await cache.put(path, response);
  }
}

async function storeScreen(path, response, gen) {
  const html = await response.text();
  if (gen !== generation) return;
  const headers = new Headers(response.headers);
  // The body is stored decoded: it must not claim an encoding or another length.
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.set('x-kept-at', new Date().toISOString());
  const cache = await caches.open(SCREENS);
  await cache.put(path, new Response(html, { status: 200, statusText: 'OK', headers }));
  await keepFiles(cache, html, gen);
}

/** Drops screens no longer listed or past their window, then files no kept screen needs. */
async function prune(kept) {
  const cache = await caches.open(SCREENS);
  const pages = [];
  const files = [];
  for (const request of await cache.keys()) {
    const path = pathOf(request.url);
    if (path === KEEP_LIST) continue;
    (KEPT_FILE.test(path) ? files : pages).push(request);
  }
  const needed = new Set();
  for (const request of pages) {
    if (!allowed(kept, pathOf(request.url))) {
      await cache.delete(request);
      continue;
    }
    const page = await cache.match(request);
    for (const ref of refsIn(await page.text())) needed.add(ref);
  }
  // And what the needed stylesheets and chunks name in turn.
  const queue = [...needed];
  while (queue.length) {
    const path = queue.pop();
    if (!/\.(css|js)$/.test(path)) continue;
    const file = await cache.match(path);
    if (!file) continue;
    for (const ref of refsIn(await file.text())) {
      if (!needed.has(ref)) {
        needed.add(ref);
        queue.push(ref);
      }
    }
  }
  for (const request of files) {
    if (!needed.has(pathOf(request.url))) await cache.delete(request);
  }
}

/** The page's list: store it, drop what is no longer wanted, fetch ahead what is missing or old. */
async function keepScreens(message) {
  const kept = validList(message);
  if (!kept) return;
  const gen = generation;
  const cache = await caches.open(SCREENS);
  await cache.put(
    KEEP_LIST,
    new Response(JSON.stringify(kept), { headers: { 'content-type': 'application/json' } }),
  );
  list = kept;
  await prune(kept);
  const trips = liveTrips(kept);
  // No trip in its window: no streets either. Otherwise, back under the cap.
  if (!trips.length) await caches.delete(TILES);
  else await trimTiles();
  const paths = trips.length ? [`/${kept.locale}/trips`] : [];
  for (const trip of trips) {
    for (const screen of trip.screens) paths.push(`/${kept.locale}/trips/${trip.id}${screen}`);
  }
  for (const path of paths) {
    if (gen !== generation) return;
    const copy = await cache.match(path);
    const at = Date.parse(copy?.headers.get('x-kept-at') ?? '');
    if (copy && Date.now() - at < REFRESH_MS) continue;
    let response;
    try {
      response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
    } catch {
      return; // Offline: the next list tries again.
    }
    // Sent to sign in: the session is over, keep nothing more. Sent elsewhere: not this one.
    if (response.redirected && /\/sign-in(\/|$)/.test(new URL(response.url).pathname)) return;
    if (keepable(response)) await storeScreen(path, response, gen);
  }
  if (gen === generation) await prune(kept);
  if (trips.length) await keepGuide(kept.locale, gen);
}

/** Drops the kept screens and streets; at sign-out also the phone's notifications (not on *Clear*). */
async function forget(message) {
  generation += 1;
  list = null;
  await Promise.all([
    caches.delete(SCREENS),
    caches.delete(TILES),
    message?.signOut === true ? unsubscribe() : undefined,
  ]);
}

// ——— The map's streets where the member looked ——————————————————————

let storedSinceTrim = 0;

/** A copy with its size and when it was last used, for trimming. */
function tileCopy(body, from) {
  const headers = new Headers(from.headers);
  // The body is stored decoded: it must not claim an encoding or another length.
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.set('x-kept-at', String(Date.now()));
  headers.set('x-kept-size', String(body.byteLength));
  return new Response(body, { status: 200, statusText: 'OK', headers });
}

async function storeTile(key, response, gen) {
  const body = await response.arrayBuffer();
  if (gen !== generation) return;
  await (await caches.open(TILES)).put(key, tileCopy(body, response));
  storedSinceTrim += 1;
  if (storedSinceTrim >= 25) {
    storedSinceTrim = 0;
    await trimTiles();
  }
}

/** Least recently used first out, until the copies fit under the cap. Returns what is left. */
async function trimTiles(max = MAX_TILE_BYTES) {
  const cache = await caches.open(TILES);
  const entries = [];
  for (const request of await cache.keys()) {
    const copy = await cache.match(request);
    entries.push({
      request,
      at: Number(copy?.headers.get('x-kept-at')) || 0,
      size: Number(copy?.headers.get('x-kept-size')) || 0,
    });
  }
  let total = entries.reduce((sum, e) => sum + e.size, 0);
  entries.sort((a, b) => a.at - b.at);
  for (const entry of entries) {
    if (total <= max) break;
    await cache.delete(entry.request);
    total -= entry.size;
  }
  return total;
}

/** Work that may outlive the answer; once the event is over there is nothing to extend. */
function later(event, promise) {
  const quiet = promise.catch(() => undefined);
  try {
    event.waitUntil(quiet);
  } catch {
    // The answer is sent: the work still runs while the worker is awake.
  }
}

/**
 * A tile, a label font or the tile index: the network first, and kept while
 * a trip is in its window; the copy when the network fails, errs or keeps
 * the member waiting. Used copies move to the back of the queue.
 */
async function mapResource(event, url) {
  const key = url.href;
  const keep = liveTrips(await keepList()).length > 0;
  const gen = generation;
  const cache = await caches.open(TILES);
  const copy = keep ? await cache.match(key) : undefined;
  const network = fetch(event.request).then((response) => {
    if (keep && response.ok && (response.type === 'cors' || response.type === 'basic'))
      later(event, storeTile(key, response.clone(), gen));
    return response;
  });
  if (!copy) return network;
  const waited = new Promise((resolve) => setTimeout(() => resolve(null), TILE_WAIT_MS));
  const first = await Promise.race([network.catch(() => null), waited]);
  if (first?.ok) return first;
  const answer = copy.clone();
  later(
    event,
    copy.arrayBuffer().then((body) => gen === generation && cache.put(key, tileCopy(body, copy))),
  );
  return answer;
}

/** A kept screen: the network first, the copy when it fails, errs or keeps the member waiting. */
async function keptScreen(event, path) {
  const ok = allowed(await keepList(), path);
  const gen = generation;
  // The copy to store is taken before the page starts reading the body.
  const fetched = fetch(event.request).then((response) => ({
    response,
    copy: ok && keepable(response) ? response.clone() : null,
  }));
  event.waitUntil(
    fetched.then(({ copy }) => copy && storeScreen(path, copy, gen)).catch(() => undefined),
  );
  const network = fetched.then(({ response }) => response);
  const kept = ok ? await (await caches.open(SCREENS)).match(path) : undefined;
  if (!kept) return network.catch(() => offlinePage());
  const waited = new Promise((resolve) => setTimeout(() => resolve(kept), NETWORK_WAIT_MS));
  return Promise.race([network.then((r) => (r.status >= 500 ? kept : r)), waited]).catch(
    () => kept,
  );
}

/** The start address without signal: the trip happening now, else the trip list, if kept. */
async function landing(request) {
  try {
    return await fetch(request);
  } catch {
    const kept = await keepList();
    const trips = liveTrips(kept);
    if (!trips.length) return offlinePage();
    const now = Date.now();
    const happening = trips.find((t) => Date.parse(t.start) <= now && now < Date.parse(t.end));
    const cache = await caches.open(SCREENS);
    for (const target of [
      happening && `/${kept.locale}/trips/${happening.id}`,
      `/${kept.locale}/trips`,
    ]) {
      if (target && (await cache.match(target))) return Response.redirect(target, 302);
    }
    return offlinePage();
  }
}

// ——— Notifications on the phone ———————————————————————————————————————

const PRODUCT = 'Trip Organizer';

/** A path on this site, or the start page: a message never sends the member elsewhere. */
function sitePath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || /^\/[\\/]/.test(value)) return '/';
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search : '/';
  } catch {
    return '/';
  }
}

/** The signed-in app's screens, where the bell is (not the guide or a partner page). */
const APP_SCREEN = /^\/[a-z]{2,3}(-[A-Z]{2})?\/(trips|profile)(\/|$)/;

/** Whether this phone's subscription is Apple's (Safari, iPhone, iPad). */
async function onApplePush() {
  const subscription = await self.registration?.pushManager?.getSubscription().catch(() => null);
  try {
    return Boolean(
      subscription && /(^|\.)push\.apple\.com$/.test(new URL(subscription.endpoint).hostname),
    );
  } catch {
    return false;
  }
}

/** What the server sent (docs/plans/web-push.md, section 3.1), checked. */
function pushMessage(data) {
  const text = (value, max) =>
    typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
  return {
    title: text(data?.title, 120) ?? PRODUCT,
    body: text(data?.body, 400) ?? '',
    url: sitePath(data?.url),
    tag: text(data?.tag, 120),
    urgent: data?.urgent === true,
    show: data?.show === true,
    lang: typeof data?.lang === 'string' && LOCALE.test(data.lang) ? data.lang : '',
    dir: data?.dir === 'rtl' || data?.dir === 'ltr' ? data.dir : 'auto',
  };
}

async function showPush(event) {
  let data = null;
  try {
    data = event.data ? event.data.json() : null;
  } catch {
    data = null;
  }
  const message = pushMessage(data);
  // An app screen in front has it live in the bell (D6). Not for urgent news or
  // the test the member asked for; and never on Apple's push service, which
  // drops a site's subscription after a few pushes that show nothing: there it
  // shows, silently.
  let silent = false;
  if (!message.urgent && !message.show) {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const inFront = windows.some(
      (w) =>
        w.focused && w.visibilityState === 'visible' && APP_SCREEN.test(new URL(w.url).pathname),
    );
    if (inFront) {
      if (!(await onApplePush())) return;
      silent = true;
    }
  }
  await self.registration.showNotification(message.title, {
    body: message.body,
    ...(silent ? { silent: true } : {}),
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    data: { url: message.url },
    dir: message.dir,
    ...(message.lang ? { lang: message.lang } : {}),
    // A newer message about the same thing replaces the older; urgent ones ring again.
    ...(message.tag ? { tag: message.tag, renotify: message.urgent } : {}),
  });
}

/** Opens the screen a notification is about: in the app's open window, or a new one. */
async function openFromNotification(path) {
  const url = new URL(sitePath(path), self.location.origin).href;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
  if (open) {
    // Navigate first: focusing uses up the one window action a tap allows, and a
    // window this worker does not control refuses to navigate (then a new one opens).
    const moved = await open.navigate?.(url).catch(() => null);
    if (moved) {
      await moved.focus?.().catch(() => undefined);
      return;
    }
  }
  await self.clients.openWindow(url);
}

async function unsubscribe() {
  const subscription = await self.registration?.pushManager?.getSubscription().catch(() => null);
  await subscription?.unsubscribe().catch(() => false);
}

self.addEventListener('push', (event) => event.waitUntil(showPush(event)));

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(openFromNotification(event.notification.data?.url));
});

// The browser replaced the subscription: take a new one with the same key.
self.addEventListener('pushsubscriptionchange', (event) => {
  const key = event.oldSubscription?.options?.applicationServerKey;
  if (!key) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .catch(() => undefined),
  );
});

self.addEventListener('message', (event) => {
  const message = event.data;
  if (message?.type === 'keep-screens') event.waitUntil(keepScreens(message));
  else if (message?.type === 'forget') event.waitUntil(forget(message));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (mapKind(url)) event.respondWith(mapResource(event, url));
    return;
  }
  if (KEPT_FILE_PATH.test(url.pathname)) {
    // Before pages: a PDF in the app's viewer frame is a navigation. Stored with its own
    // type and a locked-down policy (lib/offline/files.ts).
    event.respondWith(
      caches
        .open(FILES)
        .then((cache) => cache.match(url.pathname))
        .then((hit) => hit ?? new Response('Not kept', { status: 404 })),
    );
    return;
  }
  if (request.mode === 'navigate') {
    const path = pathOf(url);
    if (GUIDE_PAGE.test(url.pathname)) {
      event.respondWith(guidePage(request));
      return;
    }
    if (GUIDE_SCREEN.test(url.pathname)) {
      event.respondWith(guidePage(request, () => Response.error()));
      return;
    }
    if (TRIPS_PAGE.test(path) || TRIP_SCREEN.test(path)) {
      event.respondWith(keptScreen(event, path));
      return;
    }
    if (LANDING.test(path)) {
      event.respondWith(landing(request));
      return;
    }
    event.respondWith(fetch(request).catch(() => offlinePage()));
    return;
  }
  if (GUIDE_PICTURE.test(url.pathname)) {
    event.respondWith(guidePicture(event));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(fromCacheFirst(request));
    return;
  }
  if (url.pathname.startsWith('/app-icons/') || url.pathname.startsWith('/vendor/')) {
    event.respondWith(freshOrKept(request));
  }
});
