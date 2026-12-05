/*
 * The app's service worker (docs/06-architecture.md#offline--pwa), kept small
 * on purpose: an offline page when a page cannot load, and Next.js's hashed
 * static files from the cache. It never stores pages or trip data, so nothing
 * personal stays on the device; offline trip data is Phase 3.6.
 */
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const STATIC = `static-${VERSION}`;
const OFFLINE = '/offline.html';
const MAX_STATIC = 300;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll([OFFLINE, '/icons/icon-192.png']))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== SHELL && k !== STATIC).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

async function fromCacheFirst(request) {
  // Any cache: the offline page's icon is precached with the page.
  const hit = await caches.match(request);
  if (hit) return hit;
  const cache = await caches.open(STATIC);
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    // Old builds' files go first once the cache is full.
    await Promise.all(
      keys.slice(0, Math.max(0, keys.length - MAX_STATIC)).map((k) => cache.delete(k)),
    );
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(fromCacheFirst(request));
  }
});
