// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { productionLocales } from '@trip-organizer/shared';
import { words } from '@/content/guide/words';
import { screens } from '@/content/guide-screens/screens';
import { isLiveScreen, liveScreenPath, loadRecording, type LiveScreenId } from './live';
import { fillPath, guideId, inLanguage, requestKey } from './recording';
import { installReplay } from './replay';

const PARSE = 'http://localhost:1337/parse';
const AT = '2027-06-03T08:00:00.000Z';

/** The parts of a window the replay changes; the test's own globals stay as they are. */
function frame(answers: { request: string; body: unknown }[], phone?: Record<string, string>) {
  const win = {
    navigator: { onLine: false },
    location: { origin: 'http://localhost:3000' },
    fetch: (url: string) => Promise.resolve(new Response(`the network: ${url}`)),
  } as unknown as Window & typeof globalThis;
  installReplay(win, PARSE, { at: AT, answers, phone });
  return win;
}

const ask = (win: Window & typeof globalThis, path: string, body: unknown) =>
  win.fetch(`${PARSE}${path}`, { method: 'POST', body: JSON.stringify(body) });

describe('a live screen’s requests', () => {
  it('are the same question from any phone, whatever order it is written in', () => {
    const a = requestKey(
      'POST',
      '/classes/Trip',
      JSON.stringify({ where: { b: 1, a: [2, 1] }, _method: 'GET', _SessionToken: 'r:1' }),
    );
    const b = requestKey(
      'post',
      '/classes/Trip',
      JSON.stringify({ _InstallationId: 'x', _method: 'GET', where: { a: [2, 1], b: 1 } }),
    );
    expect(a).toBe(b);
    expect(a).not.toContain('r:1');
    // The order of a list is part of the question.
    expect(requestKey('POST', '/x', '{"a":[1,2]}')).not.toBe(
      requestKey('POST', '/x', '{"a":[2,1]}'),
    );
  });

  it('are answered from the recording', async () => {
    const win = frame([
      { request: requestKey('POST', '/functions/hi', '{"tripId":"t"}'), body: { result: 1 } },
    ]);
    const res = await ask(win, '/functions/hi', { tripId: 't', _SessionToken: 'guide' });
    expect(res.ok).toBe(true);
    expect(await res.json()).toEqual({ result: 1 });
    expect(win.guideReplay).toEqual({
      answered: ['POST /functions/hi {"tripId":"t"}'],
      unanswered: [],
    });
  });

  it('that were not recorded fail and are noted', async () => {
    const win = frame([]);
    const res = await ask(win, '/functions/other', {});
    expect(res.status).toBe(404);
    expect(win.guideReplay!.unanswered).toEqual(['POST /functions/other {}']);
  });

  it('asked in another language get the only answer about the same thing', async () => {
    const send = '/functions/requestSignInCode';
    const recorded = { request: `POST ${send} {"locale":"en"}`, body: { result: 'sent' } };
    const win = frame([recorded]);
    expect(await (await ask(win, send, { locale: 'sv' })).json()).toEqual({ result: 'sent' });
    expect(win.guideReplay!.unanswered).toEqual([]);
    // With two of them, neither can be told to be the right one.
    const unsure = frame([recorded, { ...recorded, request: `POST ${send} {"locale":"fi"}` }]);
    expect((await ask(unsure, send, { locale: 'sv' })).status).toBe(404);
  });

  it('for the kept map and its code go to the network', async () => {
    const win = frame([]);
    for (const url of ['http://localhost:3000/guide/map/14/1/2.pbf', '/vendor/worker.mjs?v=1'])
      expect(await (await win.fetch(url)).text()).toContain('the network');
  });

  it('to anywhere else are held back, and nothing connects', async () => {
    const win = frame([]);
    const other = win.fetch('/en/trips/guideTrip?_rsc=1');
    const winner = await Promise.race([other, new Promise((r) => setTimeout(() => r('held'), 20))]);
    expect(winner).toBe('held');
    expect(new win.WebSocket('ws://localhost:1337/parse').readyState).toBe(0);
    expect(win.guideReplay!.unanswered).toEqual([]);
  });

  it('answers the health check, so the screen counts as online', async () => {
    const win = frame([]);
    expect((await win.fetch(`${PARSE}/health`)).ok).toBe(true);
    expect(win.navigator.onLine).toBe(true);
  });
});

describe('a live screen’s window', () => {
  it('has a clock that stands at the story’s moment', () => {
    const win = frame([]);
    expect(new win.Date().toISOString()).toBe(AT);
    expect(win.Date.now()).toBe(Date.parse(AT));
    expect(new win.Date('2027-01-02T00:00:00Z').getUTCDate()).toBe(2);
    expect(new Date() instanceof win.Date).toBe(true);
    expect(({} as unknown) instanceof win.Date).toBe(false);
  });

  it('has storage of its own, and nothing of what the app keeps for the reader', () => {
    const win = frame([]);
    win.localStorage.setItem('x', '1');
    expect(win.localStorage.getItem('x')).toBe('1');
    expect(Object.keys(win.localStorage)).toEqual(['x']);
    win.localStorage.removeItem('x');
    expect(win.localStorage.length).toBe(0);
    expect(win.sessionStorage.length).toBe(0);
    expect(win.caches).toBeUndefined();
    expect(win.indexedDB).toBeUndefined();
  });

  it('starts with what the phone in the story remembers', () => {
    const win = frame([], { to_simple: '1' });
    expect(win.localStorage.getItem('to_simple')).toBe('1');
    expect(win.sessionStorage.length).toBe(0);
  });
});

describe('the recording', () => {
  it('speaks every language the app ships', async () => {
    const recorded = (Object.keys(screens) as LiveScreenId[]).filter(
      (id) => screens[id].view !== 'email',
    );
    for (const locale of productionLocales)
      for (const id of recorded) {
        const screen = await loadRecording(id, locale);
        if (screen.trip) expect(screen.trip.title).toEqual({ default: words.tripTitle[locale] });
        expect(JSON.stringify(screen)).not.toMatch(/\$(word|text)/);
      }
  });

  it('falls back to English for a language without words, and refuses an unknown text', () => {
    expect(inLanguage({ $word: 'boat' }, 'en-XB')).toEqual({ default: words.boat.en });
    // What someone wrote is a plain text, not one with translations.
    expect(inLanguage({ text: { $text: 'chatQuestion' } }, 'sv')).toEqual({
      text: words.chatQuestion.sv,
    });
    expect(() => inLanguage({ a: [{ $word: 'nope' }] }, 'en')).toThrow(/nope/);
  });

  it('is found by a screen’s id only, at the address of its view', () => {
    expect(isLiveScreen('packing')).toBe(true);
    expect(isLiveScreen('toString')).toBe(false);
    expect(liveScreenPath('dish-picker', 'ar')).toBe('/ar/guide-screen/activity/dish-picker');
    expect(fillPath(screens['dish-picker'].path, guideId)).toBe(
      '/trips/guideTrip/activity/guideLunch',
    );
  });
});
