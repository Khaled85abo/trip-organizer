// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { inWindow, ORIGIN, startWorker } from './workerSandbox';

/**
 * The guide without signal (docs/plans/guide-live-screens.md, 4): with a trip
 * that is near, the worker keeps the topics a member may need on the way with
 * their live screens, code and pictures; without one it keeps none of it.
 */
const SCREEN = `${ORIGIN}/en/guide-screen/map/help-sheet`;
const CHUNK = `${ORIGIN}/_next/static/chunks/live.js`;
const ICON = `${ORIGIN}/app-icons/menu.webp`;
const PICTURE = `${ORIGIN}/guide/media/cover-1.webp`;

const page = (html: string) => {
  const response = new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  Object.defineProperty(response, 'type', { value: 'basic' });
  return response;
};

function start() {
  const w = startWorker();
  w.net.answer = (url) => {
    if (/\/en\/guide(-screen)?(\/|$)/.test(url))
      return page(
        url === SCREEN
          ? '<script src="/_next/static/chunks/live.js"></script>{"url":"/guide/media/cover-1.webp"}'
          : '<p>A page</p>',
      );
    if ([CHUNK, PICTURE, ICON].includes(url)) return new Response('a file');
    return new Response('', { status: 404 });
  };
  const kept = () =>
    [...w.stores].flatMap(([name, cache]) =>
      name.startsWith('guide-') ? [...cache.entries.keys()] : [],
    );
  return { ...w, kept };
}

describe('the guide in the service worker', () => {
  it('keeps the live screens with their files once a trip is near', async () => {
    const w = start();
    await w.message({ ...inWindow, trips: [] });
    expect(w.kept()).toEqual([]);

    await w.message(inWindow);
    expect(w.kept()).toEqual(
      expect.arrayContaining([`${ORIGIN}/en/guide/member/help`, SCREEN, CHUNK, PICTURE, ICON]),
    );
  });

  it('does it once, and again when the connection was lost half way', async () => {
    const w = start();
    const guide = () => w.net.fetched.filter((url) => url.includes('/guide')).length;
    const answer = w.net.answer;
    w.net.answer = (url) => {
      if (url === SCREEN) throw new TypeError('Failed to fetch');
      return answer(url);
    };
    await w.message(inWindow);
    expect(w.kept()).not.toContain(SCREEN);

    w.net.answer = answer;
    await w.message(inWindow);
    expect(w.kept()).toContain(SCREEN);

    const before = guide();
    await w.message(inWindow);
    expect(guide()).toBe(before);
  });
});
