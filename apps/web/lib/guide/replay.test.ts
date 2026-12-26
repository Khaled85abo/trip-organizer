// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { productionLocales } from '@trip-organizer/shared';
import { words } from '@/content/guide/words';
import { isLiveScreen, liveScreenIds, loadRecording } from './live';
import { inLanguage, requestKey } from './recording';
import { installReplay } from './replay';

const PARSE = 'http://localhost:1337/parse';
const AT = '2027-06-03T08:00:00.000Z';

/** The parts of a window the replay changes; the test's own globals stay as they are. */
function frame(answers: { request: string; body: unknown }[], storage = {}) {
  const win = { navigator: { onLine: false } } as unknown as Window & typeof globalThis;
  installReplay(win, PARSE, { at: AT, storage, answers });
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

  it('has storage of its own', () => {
    const win = frame([], { to_packing: '["a"]' });
    expect(win.localStorage.getItem('to_packing')).toBe('["a"]');
    win.localStorage.setItem('x', '1');
    expect(Object.keys(win.localStorage)).toEqual(['to_packing', 'x']);
    win.localStorage.removeItem('x');
    expect(win.localStorage.length).toBe(1);
    expect(win.sessionStorage.length).toBe(0);
  });
});

describe('the recordings', () => {
  it('speak every language the app ships', async () => {
    for (const id of liveScreenIds) {
      const recording = await loadRecording(id);
      expect(recording.id).toBe(id);
      for (const locale of productionLocales) {
        const filled = inLanguage(recording, locale);
        expect(filled.trip.title).toEqual({ default: words.tripTitle[locale] });
        expect(JSON.stringify(filled)).not.toContain('$word');
      }
    }
  });

  it('fall back to English for a language without words, and refuse an unknown text', () => {
    expect(inLanguage({ $word: 'boat' }, 'en-XB')).toEqual({ default: words.boat.en });
    expect(() => inLanguage({ a: [{ $word: 'nope' }] }, 'en')).toThrow(/nope/);
  });

  it('are found by id only', () => {
    expect(isLiveScreen('packing')).toBe(true);
    expect(isLiveScreen('toString')).toBe(false);
  });
});
