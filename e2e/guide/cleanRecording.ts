import type { Recording } from '../../apps/web/lib/guide/recording';
import { sameEverywhere, words } from '../../apps/web/content/guide/words';

/**
 * Makes what the server answered fit to commit (docs/plans/guide-live-screens.md,
 * 2.1): texts become references to the demo trip's words, ids and the times of
 * seeding become fixed ones, and anything secret stops the recording.
 */
const byEnglish = new Map(Object.entries(words).map(([key, w]) => [w.en, key]));

/** A field no screen reads: who may read a row is the server's business. */
const DROPPED = new Set(['ACL']);

const SECRET_KEY = /token|password|secret|signature|privatekey/i;
const SECRET_VALUE = /X-Amz-|[?&](token|signature|expires)=|\/files\/|^r:[0-9a-f]{32}$|data:image/i;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** `{ default: 'Boat to Sandhamn', i18n: {…} }` → `{ $word: 'boat' }`. */
function wordsToRefs(value: unknown, at: string, problems: string[]): unknown {
  if (Array.isArray(value)) return value.map((v, i) => wordsToRefs(v, `${at}[${i}]`, problems));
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
      if (SECRET_KEY.test(k) && v) problems.push(`${at}.${k}: looks like a secret`);
      findSecrets(v, `${at}.${k}`, problems);
    }
  else if (typeof value === 'string' && SECRET_VALUE.test(value))
    problems.push(`${at}: "${value.slice(0, 40)}…" looks like a secret or a file's address`);
}

/** Every id in the answers, in the order met: under `objectId`, `id`, `…Id`, `…Ids`. */
function collectIds(value: unknown, found: Set<string>, key = '') {
  if (Array.isArray(value)) value.forEach((v) => collectIds(v, found, key));
  else if (isObject(value)) for (const [k, v] of Object.entries(value)) collectIds(v, found, k);
  else if (
    typeof value === 'string' &&
    /^(objectId|id|.*Ids?)$/.test(key) &&
    /^[A-Za-z0-9]{10}$/.test(value)
  )
    found.add(value);
}

const ISO = /\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z/g;
/** Where the times of seeding move to: a calm week in the story, in the same order. */
const SEEDED = Date.parse('2027-05-03T08:00:00.000Z');

export function cleanRecording(
  raw: Recording,
  { ids, seededAt }: { ids: Record<string, string>; seededAt: string },
): Recording {
  const problems: string[] = [];
  const answers = raw.answers
    .map((a, i) => ({
      request: a.request,
      body: wordsToRefs(a.body, `answer ${i + 1} (${a.request.slice(0, 60)})`, problems),
    }))
    // Ids are numbered in the order met, so the order must not depend on which answer came first.
    .sort((a, b) => (a.request < b.request ? -1 : 1));
  const recording = {
    ...raw,
    trip: wordsToRefs(raw.trip, 'trip', problems),
    answers,
  } as Recording;
  findSecrets({ trip: recording.trip, answers }, 'recording', problems);
  if (problems.length)
    throw new Error(
      `"${raw.id}" cannot be recorded:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );

  const names = new Map(Object.entries(ids).map(([name, id]) => [id, name]));
  const met = new Set<string>();
  collectIds({ me: recording.me, trip: recording.trip, answers }, met);
  let text = JSON.stringify(recording);
  let n = 0;
  for (const id of new Set([...names.keys(), ...met])) {
    if (!text.includes(id)) continue;
    const name = names.get(id);
    const stableId = name
      ? `guide${name[0]!.toUpperCase()}${name.slice(1)}`
      : `guide${String(++n).padStart(3, '0')}`;
    text = text.replace(new RegExp(`(?<![A-Za-z0-9])${id}(?![A-Za-z0-9])`, 'g'), stableId);
  }
  const from = Date.parse(seededAt) - 60 * 60_000;
  const wallClock = [...new Set(text.match(ISO) ?? [])]
    .filter((t) => Date.parse(t) >= from && Date.parse(t) <= Date.now())
    .sort();
  for (const [i, t] of wallClock.entries())
    text = text.replaceAll(t, new Date(SEEDED + i * 1000).toISOString());
  const cleaned = JSON.parse(text) as Recording;
  // Numbered ids are part of some requests: sorted again so that the file reads the same way.
  cleaned.answers.sort((a, b) => (a.request < b.request ? -1 : 1));
  return cleaned;
}
