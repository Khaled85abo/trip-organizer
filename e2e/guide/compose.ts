import { createHash } from 'node:crypto';
import type { RecordedAnswer, RecordedScreen, Recording } from '../../apps/web/lib/guide/recording';
import { guideId } from '../../apps/web/lib/guide/recording';
import { screens, type LiveScreenId } from '../../apps/web/content/guide-screens/screens';
import { demoToken, demoWifi, sameEverywhere, words } from '../../apps/web/content/guide/words';

/**
 * Makes what the server answered fit to commit (docs/plans/guide-live-screens.md,
 * 2.1). All screens together, so that the same thing has the same id, the same
 * time and one copy in every one of them:
 * texts become references to the demo trip's words, ids and the times of
 * seeding become fixed ones, times of the recording move to the story's
 * moment, and anything secret stops it.
 */

/** One screen as it was recorded, before cleaning. */
export interface RawScreen extends Omit<RecordedScreen, 'answers'> {
  id: LiveScreenId;
  /** With the server's clock: when its act began, and where the page's clock stood. */
  now: { since: string; at: string } | null;
  answers: RecordedAnswer[];
  /** What the screen said in the app, to compare the live screen with. */
  text: string;
}

const byEnglish = new Map(Object.entries(words).map(([key, w]) => [w.en as string, key]));

/** Fields no screen reads: who may read a row, and the session that asked. */
const DROPPED = new Set(['ACL', 'sessionToken']);

const SECRET_KEY = /token|password|secret|signature|privatekey/i;
const SECRET_VALUE = /X-Amz-|[?&](token|signature|expires)=|\/files\/|^r:[0-9a-f]{32}$|data:image/i;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** `{ default: 'Boat to Sandhamn', i18n: {…} }` → `{ $word: 'boat' }`, and a written text → `{ $text }`. */
function wordsToRefs(value: unknown, at: string, problems: string[]): unknown {
  if (Array.isArray(value)) return value.map((v, i) => wordsToRefs(v, `${at}[${i}]`, problems));
  if (typeof value === 'string')
    return byEnglish.has(value) ? { $text: byEnglish.get(value) } : value;
  if (!isObject(value)) return value;
  if (
    typeof value.default === 'string' &&
    Object.keys(value).every((k) => /^(default|i18n)$/.test(k))
  ) {
    const key = byEnglish.get(value.default);
    if (key) return { $word: key };
    if (sameEverywhere.includes(value.default)) return { default: value.default };
    problems.push(`${at}: "${value.default}" is not in content/guide/words.ts`);
    return value;
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !DROPPED.has(k))
      .map(([k, v]) => [k, wordsToRefs(v, `${at}.${k}`, problems)]),
  );
}

function findSecrets(value: unknown, at: string, problems: string[]) {
  if (Array.isArray(value)) value.forEach((v, i) => findSecrets(v, `${at}[${i}]`, problems));
  else if (isObject(value))
    for (const [k, v] of Object.entries(value)) {
      // The demo trip's invented Wi-Fi, which the guide shows on purpose; only that very word.
      if (SECRET_KEY.test(k) && v && v !== demoWifi.password && v !== demoToken)
        problems.push(`${at}.${k}: looks like a secret`);
      findSecrets(v, `${at}.${k}`, problems);
    }
  else if (typeof value === 'string' && SECRET_VALUE.test(value))
    problems.push(`${at}: "${value.slice(0, 40)}…" looks like a secret or a file's address`);
}

/**
 * Parse's ids are ten letters and digits; so are some of the app's words
 * (`facilities`). A chat message also carries the phone's own id, a UUID,
 * which a secret scanner takes for a key.
 */
const PARSE_ID = /^[A-Za-z0-9]{10}$/;
const WORD = /^[a-z]+([A-Z][a-z]+)*$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isId = (value: string, key: string) =>
  UUID.test(value) || (PARSE_ID.test(value) && (key === 'objectId' || !WORD.test(value)));

/** Every id in the answers, in the order met: under `objectId`, `id`, `…Id`, `…Ids`. */
function collectIds(value: unknown, found: Set<string>, key = '') {
  if (Array.isArray(value)) value.forEach((v) => collectIds(v, found, key));
  else if (isObject(value)) for (const [k, v] of Object.entries(value)) collectIds(v, found, k);
  else if (typeof value === 'string' && /^(objectId|id|.*Ids?)$/.test(key) && isId(value, key))
    found.add(value);
}

const ISO = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g;
const MINUTE = 60_000;
/** Where the times of seeding move to: a calm week in the story, in the same order. */
const SEEDED = Date.parse('2027-05-24T08:00:00.000Z');

/**
 * Times from the server's clock, moved to the story: what happened in the act
 * is a minute or two ago, in the same order, and what runs on (a shared place)
 * ends as long after the story's moment as it did after the recording's.
 */
function moveToStory(text: string, { since, at }: { since: string; at: string }, story: string) {
  const [from, now, then] = [Date.parse(since), Date.parse(at), Date.parse(story)];
  const times = [...new Set(text.match(ISO) ?? [])].map((t) => ({ t, ms: Date.parse(t) }));
  const recent = times.filter(({ ms }) => ms >= from && ms < now).sort((a, b) => a.ms - b.ms);
  const moved = new Map<string, number>();
  for (const [i, { t }] of recent.entries())
    moved.set(t, then - MINUTE - (recent.length - i) * 3_000);
  for (const { t, ms } of times)
    if (ms >= now && ms < now + 24 * 60 * MINUTE)
      moved.set(t, then + Math.round((ms - now) / MINUTE) * MINUTE);
  return text.replace(ISO, (t) => (moved.has(t) ? new Date(moved.get(t)!).toISOString() : t));
}

const byRequest = (a: { request: string }, b: { request: string }) =>
  a.request < b.request ? -1 : 1;

/** `Activity` or `partnerView`, and what it holds: readable, and the same for the same answer. */
function nameOf(answer: RecordedAnswer) {
  const about = /\/(?:classes|functions)\/_?(\w+)/.exec(answer.request)?.[1] ?? 'answer';
  const hash = createHash('sha256').update(JSON.stringify(answer)).digest('hex').slice(0, 8);
  return `${about}-${hash}`;
}

export function compose(
  raws: RawScreen[],
  { ids, seededAt }: { ids: Record<string, string>; seededAt: string },
): Recording {
  const problems: string[] = [];
  const names = new Map(Object.entries(ids).map(([name, id]) => [id, guideId(name)]));
  const swap = (text: string, known: Map<string, string>) =>
    text.replace(/(?<![A-Za-z0-9])[A-Za-z0-9]{10}(?![A-Za-z0-9])/g, (id) => known.get(id) ?? id);

  // The named things first: requests are then in the same order after every seed.
  let cleaned = raws.map(({ id, now, text: _, ...raw }) => {
    const answers = raw.answers.map((a, i) => ({
      request: a.request,
      body: wordsToRefs(a.body, `${id}, answer ${i + 1} (${a.request.slice(0, 60)})`, problems),
    }));
    const screen = {
      ...raw,
      trip: wordsToRefs(raw.trip, `${id}, trip`, problems),
      props: wordsToRefs(raw.props, `${id}, props`, problems),
      answers,
    };
    findSecrets(screen, id, problems);
    let text = JSON.stringify(screen);
    if (now) text = moveToStory(text, now, screens[id].at);
    const named = JSON.parse(swap(text, names)) as Omit<RecordedScreen, 'answers'> & {
      answers: RecordedAnswer[];
    };
    named.answers.sort(byRequest);
    return { id, ...named };
  });
  if (problems.length)
    throw new Error(
      `Cannot be recorded:\n${[...new Set(problems)].map((p) => `  - ${p}`).join('\n')}`,
    );

  // The rest are numbered in the order met.
  const met = new Set<string>();
  collectIds(cleaned, met);
  const numbered = new Map(
    [...met]
      .filter((id) => !id.startsWith('guide'))
      .map((id, i) => [id, `guide${String(i + 1).padStart(3, '0')}`]),
  );
  let text = swap(JSON.stringify(cleaned), numbered);
  const from = Date.parse(seededAt) - 60 * MINUTE;
  const wallClock = [...new Set(text.match(ISO) ?? [])]
    .filter((t) => Date.parse(t) >= from && Date.parse(t) <= Date.now())
    .sort();
  const fixed = new Map(
    wallClock.map((t, i) => [t, new Date(SEEDED + i * 1000).toISOString()] as const),
  );
  // What the seed set to end a while after it (an invitation's last day) ends as long after.
  const ahead = (t: string) => {
    const ms = Date.parse(t) - Date.now();
    return ms > 0 && ms < 62 * 24 * 60 * MINUTE;
  };
  text = text.replace(
    ISO,
    (t) =>
      fixed.get(t) ??
      (ahead(t)
        ? new Date(
            SEEDED +
              Math.round((Date.parse(t) - Date.parse(seededAt)) / (60 * MINUTE)) * 60 * MINUTE,
          ).toISOString()
        : t),
  );
  cleaned = JSON.parse(text) as typeof cleaned;

  const answers: Recording['answers'] = {};
  const out: Recording['screens'] = {};
  for (const { id, answers: own, ...screen } of cleaned) {
    out[id] = {
      ...screen,
      answers: own.sort(byRequest).map((a) => {
        const name = nameOf(a);
        answers[name] = a;
        return name;
      }),
    };
  }
  return { screens: out, answers };
}

/** Without the answers no screen asked for. */
export function prune(recording: Recording, used: Record<string, Set<string>>): Recording {
  const out: Recording = { screens: {}, answers: {} };
  for (const [id, screen] of Object.entries(recording.screens)) {
    const names = screen.answers.filter(
      (name) => !used[id] || used[id].has(recording.answers[name]!.request),
    );
    out.screens[id] = { ...screen, answers: names };
    for (const name of names) out.answers[name] = recording.answers[name]!;
  }
  return out;
}

/** One line per screen and per answer: a change shows what changed, and the file stays small. */
export function writeOut({ screens: list, answers }: Recording): string {
  const lines = (entries: [string, unknown][]) =>
    entries.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n');
  const sorted = Object.entries(answers).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{\n  "screens": {\n${lines(Object.entries(list))}\n  },\n  "answers": {\n${lines(sorted)}\n  }\n}\n`;
}
