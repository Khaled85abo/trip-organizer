import { requestKey, type RecordedAnswer } from './recording';

/**
 * Sets the browser of a live screen's frame up (docs/plans/guide-live-screens.md,
 * 2.2), before any of the app's screens in it starts: requests to Parse are
 * answered from the recording and everything else is held back, nothing
 * connects, the clock stands at the story's moment, and storage is a scratch
 * copy, so the reader's own data is neither read nor changed. It changes the
 * whole window: only ever for the page in the frame.
 */
export interface ReplayLog {
  /** The requests answered, by `requestKey`. */
  answered: string[];
  /** The requests to Parse the recording has no answer for: the recorder and the tests allow none. */
  unanswered: string[];
}

declare global {
  interface Window {
    guideReplay?: ReplayLog;
  }
}

export interface Replay {
  /** Where the clock stands. */
  at: string;
  storage: Record<string, string>;
  answers: RecordedAnswer[];
}

/** Parse's own "object not found", which the app takes as an answer and does not retry for long. */
const NO_ANSWER = { code: 101, error: 'Not recorded' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function scratchStorage(entries: Record<string, string>): Storage {
  const kept = new Map(Object.entries(entries));
  const storage = {
    get length() {
      return kept.size;
    },
    key: (i: number) => [...kept.keys()][i] ?? null,
    getItem: (key: string) => kept.get(String(key)) ?? null,
    setItem: (key: string, value: string) => void kept.set(String(key), String(value)),
    removeItem: (key: string) => void kept.delete(String(key)),
    clear: () => kept.clear(),
  };
  // `Object.keys(localStorage)` lists what is stored, as in a real one.
  return new Proxy(storage, {
    ownKeys: () => [...kept.keys()],
    getOwnPropertyDescriptor: (_, key) =>
      typeof key === 'string' && kept.has(key)
        ? { configurable: true, enumerable: true, value: kept.get(key) }
        : undefined,
  }) as Storage;
}

/** A clock that stands still. Dates made before it still count as dates. */
function standingClock(at: number): DateConstructor {
  const RealDate = Date;
  return class extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [number]));
      else super(at);
    }
    static override now() {
      return at;
    }
    static override [Symbol.hasInstance](value: unknown) {
      return Object.prototype.toString.call(value) === '[object Date]';
    }
  } as DateConstructor;
}

/** A live connection that never opens: the screen shows what it loaded. */
class NoSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly readyState = 0;
  send() {}
  close() {}
}

export function installReplay(win: Window & typeof globalThis, parseUrl: string, replay: Replay) {
  if (win.guideReplay) return;
  const log: ReplayLog = { answered: [], unanswered: [] };
  win.guideReplay = log;
  const answers = new Map(replay.answers.map((a) => [a.request, a.body]));
  const base = parseUrl.replace(/\/$/, '');

  win.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = request?.url ?? String(input);
    // Next.js looking ahead at the screens the links lead to: nobody can follow them here.
    if (!url.startsWith(`${base}/`)) return new Promise<Response>(() => {});
    const path = url.slice(base.length);
    if (path === '/health') return json({ status: 'ok' });
    const body = typeof init?.body === 'string' ? init.body : request ? await request.text() : null;
    const key = requestKey(init?.method ?? request?.method ?? 'GET', path, body);
    if (!answers.has(key)) {
      log.unanswered.push(key);
      return json(NO_ANSWER, 404);
    }
    log.answered.push(key);
    return json(answers.get(key));
  };
  win.WebSocket = NoSocket as unknown as typeof WebSocket;
  win.Date = standingClock(Date.parse(replay.at));
  Object.defineProperty(win.navigator, 'onLine', { configurable: true, get: () => true });
  for (const [name, entries] of [
    ['localStorage', replay.storage],
    ['sessionStorage', {}],
  ] as const)
    Object.defineProperty(win, name, { configurable: true, value: scratchStorage(entries) });
}
