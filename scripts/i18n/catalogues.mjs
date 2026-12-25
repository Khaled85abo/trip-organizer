/**
 * The app's translatable words, wherever they live (docs/plans/languages.md, 5):
 * the web app's messages (ICU), the server's emails and notices (`{name}`
 * placeholders) and the sign-in pages' own lines (Keycloak properties). Shared
 * by `npm run i18n:check` and `npm run i18n:translate`, so a translation is
 * judged the same way whoever wrote it.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

export const ROOT = new URL('../../', import.meta.url).pathname;

/**
 * @typedef {{ id: 'web' | 'server' | 'keycloak', label: string, dir: string,
 *   format: 'json' | 'properties', syntax: 'icu' | 'braces' | 'plain' }} CatalogueSet
 * @type {CatalogueSet[]}
 */
export const sets = [
  { id: 'web', label: 'the app', dir: 'apps/web/messages', format: 'json', syntax: 'icu' },
  {
    id: 'server',
    label: 'emails and server notices',
    dir: 'apps/server/messages',
    format: 'json',
    syntax: 'braces',
  },
  {
    id: 'keycloak',
    label: 'the sign-in pages',
    dir: 'infra/keycloak/themes/trip-organizer/login/messages',
    format: 'properties',
    syntax: 'plain',
  },
];

const fileName = (set, lang) =>
  set.format === 'json' ? `${lang}.json` : `messages_${lang}.properties`;
export const cataloguePath = (set, lang) => join(ROOT, set.dir, fileName(set, lang));

/** The languages a set has a catalogue for. */
export function languagesIn(set) {
  const re = set.format === 'json' ? /^([a-z]{2,3})\.json$/ : /^messages_([a-z]{2,3})\.properties$/;
  return readdirSync(join(ROOT, set.dir))
    .map((f) => f.match(re)?.[1])
    .filter(Boolean)
    .sort();
}

export const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );

/** A catalogue as a flat map of key to text, or null when the language has none. */
export function loadCatalogue(set, lang) {
  const path = cataloguePath(set, lang);
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  if (set.format === 'json') return new Map(flatten(JSON.parse(text)));
  return new Map(
    text
      .split('\n')
      .filter((line) => line.trim() && !line.trimStart().startsWith('#'))
      .map((line) => {
        const at = line.indexOf('=');
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      }),
  );
}

/**
 * Writes a catalogue in the English catalogue's key order (so diffs stay
 * small), keeping only keys English has.
 */
export function saveCatalogue(set, lang, messages, reference, header) {
  const path = cataloguePath(set, lang);
  mkdirSync(dirname(path), { recursive: true });
  const keys = [...reference.keys()].filter((k) => messages.has(k));
  if (set.format === 'properties') {
    const previous = existsSync(path) ? readFileSync(path, 'utf8').split('\n')[0] : '';
    const first = previous.startsWith('#') ? previous : `# ${header}`;
    writeFileSync(path, [first, ...keys.map((k) => `${k}=${messages.get(k)}`)].join('\n') + '\n');
    return;
  }
  const tree = {};
  for (const key of keys) {
    const parts = key.split('.');
    let node = tree;
    for (const part of parts.slice(0, -1)) node = node[part] ??= {};
    node[parts.at(-1)] = messages.get(key);
  }
  writeFileSync(path, JSON.stringify(tree, null, 2) + '\n');
}

/** A short fingerprint of an English text, to see later whether it changed. */
export const sourceHash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8);

// ── Validation ────────────────────────────────────────────────────────────────

function walk(ast, found = { args: new Set(), tags: new Set(), plurals: [] }) {
  for (const el of ast) {
    if (el.type === TYPE.argument || el.type === TYPE.number || el.type === TYPE.date)
      found.args.add(el.value);
    else if (el.type === TYPE.time) found.args.add(el.value);
    else if (el.type === TYPE.plural || el.type === TYPE.select) {
      found.args.add(el.value);
      // Ordinals (selectordinal) follow other rules; this app uses cardinals only.
      if (el.type === TYPE.plural && el.pluralType !== 'ordinal')
        found.plurals.push(Object.keys(el.options));
      for (const opt of Object.values(el.options)) walk(opt.value, found);
    } else if (el.type === TYPE.tag) {
      found.tags.add(el.value);
      walk(el.children, found);
    }
  }
  return found;
}

// zero, one and two may also be written as exact matches (=0, =1, =2).
const exact = { zero: '=0', one: '=1', two: '=2' };

/** The plural forms a language's messages must cover (none beyond one/other). */
export function requiredPluralForms(lang) {
  const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
  return forms.length > 2 ? forms : [];
}

const braces = (text) => new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));

function compareSets(kind, mine, theirs, problems) {
  for (const x of mine)
    if (!theirs.has(x)) problems.push(`uses ${kind} ${x}, which English has not`);
  for (const x of theirs) if (!mine.has(x)) problems.push(`leaves out ${kind} ${x}`);
}

/**
 * What is wrong with one translated message, compared with its English source:
 * empty, not valid ICU, other placeholders or tags than English, or plural
 * forms the language needs and the message lacks. An empty list means it is fine.
 */
export function validateMessage(lang, value, source, syntax) {
  if (typeof value !== 'string' || value.trim() === '') return ['is empty'];
  const problems = [];
  if (syntax === 'braces') {
    compareSets('placeholder', braces(value), braces(source), problems);
    return problems;
  }
  if (syntax === 'plain') {
    // Keycloak's properties are written as key=value lines: a line break would
    // add keys, a backslash would escape; markup English lacks is refused, and
    // the {0}-style placeholders must stay (docs/plans/security-review-2.md, S54).
    if (/[\r\n]/.test(value)) problems.push('has a line break');
    if (value.includes('\\')) problems.push('has a backslash');
    if (/[<>]/.test(value) && !/[<>]/.test(source)) problems.push('has markup English lacks');
    compareSets('placeholder', braces(value), braces(source), problems);
    return problems;
  }
  let mine;
  try {
    mine = walk(parse(value));
  } catch (err) {
    return [`is not valid ICU (${err.message})`];
  }
  const theirs = walk(parse(source));
  compareSets('placeholder', mine.args, theirs.args, problems);
  compareSets('tag', mine.tags, theirs.tags, problems);
  const needed = requiredPluralForms(lang);
  for (const categories of mine.plurals) {
    const missing = needed.filter((c) => !categories.includes(c) && !categories.includes(exact[c]));
    if (missing.length) problems.push(`lacks plural forms ${missing.join(', ')}`);
  }
  return problems;
}

// ── What a translation was made from ─────────────────────────────────────────

const sourcesPath = (lang) => join(ROOT, 'scripts/i18n/sources', `${lang}.json`);

/**
 * For each translated key, a fingerprint of the English it was translated
 * from: `{ web: { key: hash }, server: {…}, keycloak: {…}, guide: { chapter: hash } }`.
 * A key whose English has changed since is stale and gets translated again.
 */
export function loadSources(lang) {
  const path = sourcesPath(lang);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

export function saveSources(lang, sources) {
  const path = sourcesPath(lang);
  mkdirSync(dirname(path), { recursive: true });
  const sorted = Object.fromEntries(
    Object.keys(sources)
      .sort()
      .map((set) => [
        set,
        Object.fromEntries(Object.entries(sources[set]).sort(([a], [b]) => a.localeCompare(b))),
      ]),
  );
  writeFileSync(path, JSON.stringify(sorted, null, 2) + '\n');
}

/** Keys translated from an English text that has since changed. */
export function staleKeys(sources, setId, reference) {
  const seen = sources[setId] ?? {};
  return [...reference.keys()].filter(
    (key) => seen[key] && seen[key] !== sourceHash(reference.get(key)),
  );
}
