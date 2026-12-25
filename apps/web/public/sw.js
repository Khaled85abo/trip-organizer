/*
 * The app's service worker (docs/06-architecture.md#offline--pwa), kept small
 * on purpose: an offline page when a page cannot load, and Next.js's hashed
 * static files from the cache. It never stores the app's pages or trip data,
 * so nothing personal stays on the device; offline trip data is Phase 3.6.
 *
 * The one exception is the guide (docs/plans/guide.md, 6): public pages with
 * no personal data. Its pages are kept as they are read (and the story ahead
 * of time), and its pictures once seen, so the installed app can open the
 * story without signal.
 */
const VERSION = 'v4';
const SHELL = `shell-${VERSION}`;
const STATIC = `static-${VERSION}`;
const GUIDE = `guide-${VERSION}`;
const OFFLINE = '/offline.html';
const MAX_STATIC = 300;
const MAX_GUIDE = 400;

// Any language's guide, as it is read (the story ahead of time comes in English and Swedish).
const GUIDE_PAGE = /^\/[a-z]{2,3}(-[A-Z]{2})?\/guide(\/|$)/;
const GUIDE_PICTURE = /^\/(guide\/shots|weather\/temporary)\//;
const STORY = [
  '',
  '/invitation',
  '/six-digits',
  '/tell-them-once',
  '/things-that-need-you',
  '/choosing-lunch',
  '/getting-there',
  '/trip-morning',
  '/free-afternoon',
  '/plan-changes',
  '/lost',
  '/memories',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll([OFFLINE, '/icons/icon-192.png']);
      // The story ahead of time, in both languages. A page that fails does not stop the install.
      const guide = await caches.open(GUIDE);
      await Promise.all(
        ['en', 'sv'].flatMap((locale) =>
          STORY.map((slug) => guide.add(`/${locale}/guide/story${slug}`).catch(() => {})),
        ),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL && k !== STATIC && k !== GUIDE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

async function fromCacheFirst(request) {
  // Any cache: the offline page's icon is precached with the page.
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

/**
 * A guide picture: the kept copy at once, refreshed in the background, since a
 * new capture keeps the file's name (npm run guide:capture).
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

/** A guide page: the network first, so it is current; the kept copy without signal. */
async function guidePage(request) {
  const cache = await caches.open(GUIDE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(request, response.clone());
      await trim(cache, MAX_GUIDE);
    }
    return response;
  } catch {
    return (await cache.match(request)) ?? (await caches.match(OFFLINE));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (GUIDE_PAGE.test(url.pathname)) {
      event.respondWith(guidePage(request));
      return;
    }
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (GUIDE_PICTURE.test(url.pathname)) {
    event.respondWith(guidePicture(event));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(fromCacheFirst(request));
  }
});
