import type { Language } from '@trip-organizer/shared';
import type { TripRecord } from '@/lib/parse/server';
import { words } from '../../content/guide/words';

/**
 * A live screen's recording (docs/plans/guide-live-screens.md, 2.1): what the
 * server answered while one persona looked at one screen of the demo trip.
 * `npm run guide:record` writes them to `content/guide-screens/<id>.json`; the
 * page `/<language>/guide-screen/<id>` answers the screen's requests from it.
 */
export interface Recording {
  id: string;
  /** Where the guide shows it. */
  for: string;
  device: 'phone' | 'desktop';
  /** The story's moment: where the clock stands. */
  at: string;
  /** The address in the app, without the language. */
  path: string;
  /** The persona looking at it. */
  me: { userId: string; name: string; email: string };
  /** The trip as the server reads it for the trip's frame, and the persona's role on it. */
  trip: TripRecord;
  role: 'owner' | 'co_organizer' | 'helper' | 'member';
  /** What the persona's phone had stored, by key. */
  storage: Record<string, string>;
  answers: RecordedAnswer[];
}

export interface RecordedAnswer {
  /** `requestKey` of the request it answers. */
  request: string;
  body: unknown;
}

/** What a request says about who sends it; the same request from another phone is the same question. */
const SENDER = ['_SessionToken', '_InstallationId', '_ClientVersion', '_ApplicationId'];

/** The same value whatever order its keys were written in. */
export function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => [k, stable(v)]),
  );
}

/** What a request asks, without who asks: its method, its path under Parse's address, its question. */
export function requestKey(method: string, path: string, body?: string | null): string {
  let question = body ?? '';
  try {
    const parsed = JSON.parse(question) as Record<string, unknown>;
    question = JSON.stringify(
      stable(Object.fromEntries(Object.entries(parsed).filter(([k]) => !SENDER.includes(k)))),
    );
  } catch {
    // Not JSON: compared as it is.
  }
  return `${method.toUpperCase()} ${path} ${question}`.trim();
}

/** A text of the demo trip, by its key in `content/guide/words.ts`. */
export interface WordRef {
  $word: string;
}

export const isWordRef = (value: unknown): value is WordRef =>
  typeof value === 'object' &&
  value !== null &&
  Object.keys(value).length === 1 &&
  typeof (value as WordRef).$word === 'string';

/** The recording with the demo trip's texts in one language: only that language is sent to the reader. */
export function inLanguage<T>(value: T, locale: string): T {
  const fill = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(fill);
    if (isWordRef(v)) {
      const word = (words as Record<string, Partial<Record<Language, string>>>)[v.$word];
      if (!word) throw new Error(`The guide's demo trip has no words for "${v.$word}"`);
      return { default: word[locale as Language] ?? word.en };
    }
    if (v === null || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
  };
  return fill(value) as T;
}
