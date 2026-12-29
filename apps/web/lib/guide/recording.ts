import type { Language } from '@trip-organizer/shared';
import type { TripRecord } from '@/lib/parse/server';
import { words } from '../../content/guide/words';

/**
 * What the live screens were recorded with (docs/plans/guide-live-screens.md,
 * 2.1): what the server answered while the demo trip's people looked at it.
 * `npm run guide:record` writes `content/guide-screens/recording.json`; the
 * page `/<language>/guide-screen/<view>/<id>` answers a screen's requests from it.
 */
export interface Recording {
  screens: Record<string, RecordedScreen>;
  /** Each answer once, whatever the number of screens that use it. */
  answers: Record<string, RecordedAnswer>;
}

export interface RecordedScreen {
  /** The persona looking at it; null for someone without an account. */
  me: { userId: string; name: string; email: string } | null;
  /** The trip as the server reads it for the trip's frame, and the persona's role on it. */
  trip: TripRecord | null;
  role: 'owner' | 'co_organizer' | 'helper' | 'member' | null;
  /** What the page itself read on the server: an invitation, a partner's view. */
  props?: unknown;
  /** The answers it uses, by their name in `answers`. */
  answers: string[];
}

export interface RecordedAnswer {
  /** `requestKey` of the request it answers. */
  request: string;
  body: unknown;
}

/** The ids of the demo trip's own things: `lunch` is `guideLunch` in every recording. */
export const guideId = (name: string) => `guide${name[0]!.toUpperCase()}${name.slice(1)}`;

/** `/trips/{trip}/activity/{lunch}` with the ids in place. */
export const fillPath = (path: string, idOf: (name: string) => string) =>
  path.replace(/\{(\w+)\}/g, (_, name: string) => idOf(name));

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

/**
 * A text of the demo trip, by its key in `content/guide/words.ts`: `$word` where
 * the app keeps a text with its translations, `$text` where someone wrote it
 * (a message in the chat) and the reader is shown it in their language.
 */
export type WordRef = { $word: string } | { $text: string };

const isWordRef = (value: object): value is WordRef => {
  const keys = Object.keys(value);
  return keys.length === 1 && (keys[0] === '$word' || keys[0] === '$text');
};

/** A text of the demo trip in one language. */
export function wordIn(key: string, locale: string): string {
  const word = (words as Record<string, Partial<Record<Language, string>>>)[key];
  if (!word) throw new Error(`The guide's demo trip has no words for "${key}"`);
  return word[locale as Language] ?? word.en!;
}

/** The recording with the demo trip's texts in one language: only that language is sent to the reader. */
export function inLanguage<T>(value: T, locale: string): T {
  const fill = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(fill);
    if (v === null || typeof v !== 'object') return v;
    if (isWordRef(v))
      return '$word' in v ? { default: wordIn(v.$word, locale) } : wordIn(v.$text, locale);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
  };
  return fill(value) as T;
}
