/**
 * Machine-drafted translations (docs/plans/languages.md, 5):
 *
 *   npm run i18n:translate -- fi fa          what is missing, invalid or stale in Finnish and Persian
 *   npm run i18n:translate -- --all          every language but English
 *   npm run i18n:translate -- fi --only web,guide
 *   npm run i18n:translate -- fi --dry-run   list the work, call nothing
 *   npm run i18n:translate -- fi --mark      a person wrote or fixed the words: record them as current
 *
 * Covers the app's messages, the server's emails and notices, the sign-in
 * pages' own lines and the guide's topics. Claude translates with the brief
 * (scripts/i18n/brief.md), the language's notes (scripts/i18n/notes/<code>.md)
 * and the glossary (scripts/i18n/glossary.json, whose missing column it drafts
 * first). Every answer is checked like `npm run i18n:check` checks a person's
 * work; a message that fails goes back once with its problems, and one that
 * fails again is left out, so the check names it.
 *
 * scripts/i18n/sources/<code>.json keeps a fingerprint of the English each
 * translation was made from, so an English text that changes is translated
 * again, with the old translation as a reference.
 *
 * Only the app's own words are sent: no trip, member or health data. A
 * language must have its row in packages/shared/src/i18n/locales.ts first, and
 * a native speaker reviews the safety wording before `reviewed` turns true.
 *
 * Credentials: `ant auth login`, or ANTHROPIC_API_KEY.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { compile } from '@mdx-js/mdx';
import { isLanguage, languages, type Language } from '../packages/shared/src/i18n/locales';
import {
  loadCatalogue,
  loadSources,
  requiredPluralForms,
  ROOT,
  saveCatalogue,
  saveSources,
  sets,
  sourceHash,
  staleKeys,
  validateMessage,
} from './i18n/catalogues.mjs';

const MODEL = 'claude-opus-5-5';
const CHUNK_CHARS = 9_000;
const CHUNK_ITEMS = 120;
const PARALLEL = 4;

const GUIDE = join(ROOT, 'apps/web/content/guide');
const GLOSSARY = join(ROOT, 'scripts/i18n/glossary.json');

type Sources = Record<string, Record<string, string>>;
type Glossary = Record<string, { note?: string } & Record<string, string>>;
interface Item {
  key: string;
  english: string;
  previous?: string;
  problems?: string[];
}

// ── Arguments ────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const onlyArg = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined;
const only = onlyArg ? new Set(onlyArg.split(',')) : null;
const wanted = (id: string) => !only || only.has(id);
const dryRun = flag('dry-run');
const mark = flag('mark');
const requested = flag('all')
  ? Object.keys(languages).filter((l) => l !== 'en')
  : args.filter((a) => !a.startsWith('--') && a !== onlyArg);

if (!requested.length) {
  console.error('Name the languages (npm run i18n:translate -- fi fa) or use --all.');
  process.exit(1);
}
for (const lang of requested) {
  if (lang === 'en' || !isLanguage(lang)) {
    console.error(
      `${lang}: not a language of the app. Add its row to packages/shared/src/i18n/locales.ts first.`,
    );
    process.exit(1);
  }
}

// ── Claude ───────────────────────────────────────────────────────────────────

let client: Anthropic | null = null;
const usage = { input: 0, cached: 0, output: 0, calls: 0 };

function systemPrompt(lang: Language, glossary: Glossary): string {
  const { name, dir } = languages[lang];
  const notesFile = join(ROOT, `scripts/i18n/notes/${lang}.md`);
  const notes = existsSync(notesFile) ? readFileSync(notesFile, 'utf8') : '';
  const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories.join(', ');
  const terms = Object.entries(glossary)
    .filter(([term]) => !term.startsWith('_'))
    .map(([term, entry]) => `- ${term} (${entry.note ?? ''}): ${entry[lang] ?? '(choose one)'}`)
    .join('\n');
  return [
    readFileSync(join(ROOT, 'scripts/i18n/brief.md'), 'utf8'),
    `## The language\n\nTranslate from English into ${name} (${lang}), written ${dir === 'rtl' ? 'right to left' : 'left to right'}. Its plural forms: ${forms}.`,
    notes,
    `## Glossary\n\nUse these words, always the same way:\n\n${terms}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** One request, answered as JSON that matches `schema`. */
async function ask<T>(system: string, prompt: string, schema: Record<string, unknown>): Promise<T> {
  client ??= new Anthropic({ maxRetries: 4 });
  const stream = client.beta.messages.stream({
    model: MODEL,
    max_tokens: 64_000,
    // A declined request is retried on the model the API recommends for it.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high', format: { type: 'json_schema', schema } },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: prompt }],
  });
  const message = await stream.finalMessage();
  usage.calls += 1;
  usage.input += message.usage.input_tokens;
  usage.cached += message.usage.cache_read_input_tokens ?? 0;
  usage.output += message.usage.output_tokens;
  if (message.stop_reason === 'refusal') throw new Error('declined');
  if (message.stop_reason === 'max_tokens') throw new TooLong();
  const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  return JSON.parse(text) as T;
}

class TooLong extends Error {}

const translationsSchema = {
  type: 'object',
  properties: {
    translations: {
      type: 'array',
      items: {
        type: 'object',
        properties: { key: { type: 'string' }, text: { type: 'string' } },
        required: ['key', 'text'],
        additionalProperties: false,
      },
    },
  },
  required: ['translations'],
  additionalProperties: false,
};

async function translateItems(
  system: string,
  setLabel: string,
  items: Item[],
): Promise<Map<string, string>> {
  const prompt = [
    `Translate these messages from ${setLabel}. Answer with one translation per key.`,
    'Where an item has `problems`, an earlier translation had them: fix them.',
    '',
    JSON.stringify(items, null, 1),
  ].join('\n');
  try {
    const { translations } = await ask<{ translations: { key: string; text: string }[] }>(
      system,
      prompt,
      translationsSchema,
    );
    return new Map(translations.map((t) => [t.key, t.text]));
  } catch (err) {
    if (err instanceof TooLong && items.length > 1) {
      const half = Math.ceil(items.length / 2);
      const [a, b] = await Promise.all([
        translateItems(system, setLabel, items.slice(0, half)),
        translateItems(system, setLabel, items.slice(half)),
      ]);
      return new Map([...a, ...b]);
    }
    throw err;
  }
}

/** Runs `tasks` with at most PARALLEL at a time. */
async function pool<T>(tasks: (() => Promise<T>)[]): Promise<T[]> {
  const results: T[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(PARALLEL, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++;
        results[i] = await tasks[i]!();
      }
    }),
  );
  return results;
}

function chunk(items: Item[]): Item[][] {
  const chunks: Item[][] = [];
  let current: Item[] = [];
  let size = 0;
  for (const item of items) {
    const length = item.english.length + (item.previous?.length ?? 0);
    if (current.length && (size + length > CHUNK_CHARS || current.length >= CHUNK_ITEMS)) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(item);
    size += length;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

// ── Glossary ─────────────────────────────────────────────────────────────────

async function ensureGlossary(lang: Language): Promise<Glossary> {
  const glossary = JSON.parse(readFileSync(GLOSSARY, 'utf8')) as Glossary;
  const missing = Object.keys(glossary).filter((t) => !t.startsWith('_') && !glossary[t]![lang]);
  if (!missing.length || dryRun) return glossary;
  console.log(`${lang}: drafting ${missing.length} glossary term(s)`);
  const items = missing.map((term) => ({ term, note: glossary[term]!.note ?? '' }));
  const { terms } = await ask<{ terms: { term: string; translation: string }[] }>(
    systemPrompt(lang, glossary),
    `Choose the word this app will always use for each term, as a well-made app in this language would.\n\n${JSON.stringify(items, null, 1)}`,
    {
      type: 'object',
      properties: {
        terms: {
          type: 'array',
          items: {
            type: 'object',
            properties: { term: { type: 'string' }, translation: { type: 'string' } },
            required: ['term', 'translation'],
            additionalProperties: false,
          },
        },
      },
      required: ['terms'],
      additionalProperties: false,
    },
  );
  for (const { term, translation } of terms)
    if (glossary[term] && translation.trim()) glossary[term]![lang] = translation.trim();
  writeFileSync(GLOSSARY, JSON.stringify(glossary, null, 2) + '\n');
  return glossary;
}

// ── Catalogues ───────────────────────────────────────────────────────────────

async function translateSet(
  lang: Language,
  set: (typeof sets)[number],
  sources: Sources,
  glossary: Glossary,
) {
  const reference = loadCatalogue(set, 'en')!;
  const mine = loadCatalogue(set, lang) ?? new Map<string, string>();
  const seen = (sources[set.id] ??= {});
  const stale = new Set(staleKeys(sources, set.id, reference));
  const work: Item[] = [];
  for (const [key, english] of reference) {
    const current = mine.get(key);
    const problems =
      current === undefined ? [] : validateMessage(lang, current, english, set.syntax);
    if (current === undefined || problems.length || stale.has(key))
      work.push({
        key,
        english,
        ...(current ? { previous: current } : {}),
        ...(problems.length ? { problems } : {}),
      });
  }
  if (mark) {
    for (const [key, english] of reference)
      if (mine.has(key) && !validateMessage(lang, mine.get(key), english, set.syntax).length)
        seen[key] = sourceHash(english);
    return;
  }
  if (!work.length) return console.log(`${lang}: ${set.label} up to date`);
  console.log(`${lang}: ${set.label}, ${work.length} message(s) to translate`);
  if (dryRun) return;

  const system = systemPrompt(lang, glossary);
  const accept = (key: string, text: string, english: string) => {
    mine.set(key, text);
    seen[key] = sourceHash(english);
  };
  let rejected: Item[] = [];
  const header = `Machine translated from messages_en.properties (npm run i18n:translate); not yet reviewed.`;
  await pool(
    chunk(work).map((items) => async () => {
      const answers = await translateItems(system, set.label, items);
      for (const item of items) {
        const text = answers.get(item.key);
        const problems =
          text === undefined
            ? ['no answer']
            : validateMessage(lang, text, item.english, set.syntax);
        if (problems.length) rejected.push({ ...item, problems });
        else accept(item.key, text!, item.english);
      }
      saveCatalogue(set, lang, mine, reference, header);
      saveSources(lang, sources);
    }),
  );
  if (rejected.length) {
    const retry = rejected;
    rejected = [];
    for (const items of chunk(retry)) {
      const answers = await translateItems(system, set.label, items);
      for (const item of items) {
        const text = answers.get(item.key);
        const problems =
          text === undefined
            ? ['no answer']
            : validateMessage(lang, text, item.english, set.syntax);
        if (problems.length) rejected.push({ ...item, problems });
        else accept(item.key, text!, item.english);
      }
    }
  }
  // Fingerprints of keys English no longer has go with them.
  for (const key of Object.keys(seen)) if (!reference.has(key)) delete seen[key];
  saveCatalogue(set, lang, mine, reference, header);
  saveSources(lang, sources);
  for (const item of rejected)
    console.warn(`  ${lang}: "${item.key}" left out: ${item.problems!.join('; ')}`);
}

// ── Guide ────────────────────────────────────────────────────────────────────

function mdxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return mdxFiles(path);
    return name.endsWith('.mdx') ? [path] : [];
  });
}

/** A topic's tags and their attributes, without the words a translation changes (alt, caption). */
function structure(source: string): string[] {
  return [...source.matchAll(/<\/?([A-Z]\w*)\b([^>]*?)\/?>/gs)].map((m) =>
    `${m[0].startsWith('</') ? '/' : ''}${m[1]} ${(m[2] ?? '')
      .replace(/\b(alt|caption)="[^"]*"/g, '')
      .replace(/\s+/g, ' ')
      .trim()}`.trim(),
  );
}

/** The meta block: a title and a summary as plain strings, nothing that runs. */
const META =
  /^export const meta = \{\s*title:\s*(['"])(?:\\.|(?!\1)[^\\\n])*\1,\s*summary:\s*(['"])(?:\\.|(?!\2)[^\\\n])*\2,?\s*\};?$/m;

/**
 * A topic's code, which no translation may change: import and export lines,
 * `{…}` expressions and lowercase HTML tags with their attributes. MDX runs as
 * code when the site is built, so a model's answer must not add any
 * (docs/plans/security-review-2.md, S54).
 */
function code(source: string): string[] {
  const body = source.replace(META, '');
  return [
    ...body.split('\n').filter((line) => /^\s*(import|export)\b/.test(line)),
    ...[...body.matchAll(/\{[^{}]*\}/g)].map((m) => m[0]).sort(),
    ...[...body.matchAll(/<\/?[a-z][\w-]*\b[^>]*>/g)].map((m) => m[0].replace(/\s+/g, ' ')).sort(),
  ];
}

async function checkTopic(text: string, english: string): Promise<string[]> {
  const problems: string[] = [];
  if (!META.test(text)) problems.push('has no meta with a title and a summary as plain strings');
  if (JSON.stringify(structure(text)) !== JSON.stringify(structure(english)))
    problems.push(
      'uses other components or attributes than English (only alt and caption may change)',
    );
  if (JSON.stringify(code(text)) !== JSON.stringify(code(english)))
    problems.push('adds or changes code, expressions or HTML tags that English does not have');
  try {
    await compile(text);
  } catch (err) {
    problems.push(`is not valid MDX (${(err as Error).message})`);
  }
  return problems;
}

const topicSchema = {
  type: 'object',
  properties: { mdx: { type: 'string' } },
  required: ['mdx'],
  additionalProperties: false,
};

async function translateGuide(lang: Language, sources: Sources, glossary: Glossary) {
  const seen = (sources.guide ??= {});
  const topics = mdxFiles(join(GUIDE, 'en')).map((f) => relative(join(GUIDE, 'en'), f));
  const work = topics.filter((topic) => {
    const target = join(GUIDE, lang, topic);
    const english = readFileSync(join(GUIDE, 'en', topic), 'utf8');
    return !existsSync(target) || (seen[topic] && seen[topic] !== sourceHash(english));
  });
  // A topic that is gone leaves no trace.
  for (const topic of Object.keys(seen)) if (!topics.includes(topic)) delete seen[topic];
  if (mark) {
    for (const topic of topics)
      if (existsSync(join(GUIDE, lang, topic)))
        seen[topic] = sourceHash(readFileSync(join(GUIDE, 'en', topic), 'utf8'));
    return;
  }
  if (!work.length) return console.log(`${lang}: the guide up to date`);
  console.log(`${lang}: the guide, ${work.length} topic(s) to translate`);
  if (dryRun) return;

  const system = systemPrompt(lang, glossary);
  const instructions = [
    'Translate this topic of the illustrated guide (MDX).',
    'Translate the prose, the list items, the meta title and summary, and every alt text.',
    'Keep everything else exactly: the components and their attributes (id, at, k…), <Ui k="…" /> as it is (it shows the app’s own label), Markdown structure, blank lines.',
    'Labels the app shows, written in quotes or bold, use the app’s words in this language.',
  ].join('\n');
  await pool(
    work.map((topic) => async () => {
      const english = readFileSync(join(GUIDE, 'en', topic), 'utf8');
      const target = join(GUIDE, lang, topic);
      const previous = existsSync(target) ? readFileSync(target, 'utf8') : null;
      let prompt = `${instructions}\n\n${previous ? `The previous translation, to keep where English still says the same:\n\n${previous}\n\n` : ''}The English topic:\n\n${english}`;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { mdx } = await ask<{ mdx: string }>(system, prompt, topicSchema);
        const problems = await checkTopic(mdx, english);
        if (!problems.length) {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, mdx.endsWith('\n') ? mdx : `${mdx}\n`);
          seen[topic] = sourceHash(english);
          saveSources(lang, sources);
          return;
        }
        prompt += `\n\nYour translation had these problems; fix them:\n- ${problems.join('\n- ')}`;
        if (attempt === 1) console.warn(`  ${lang}/${topic} left out: ${problems.join('; ')}`);
      }
    }),
  );
}

// ── Run ──────────────────────────────────────────────────────────────────────

try {
  for (const lang of requested as Language[]) {
    const sources = loadSources(lang) as Sources;
    const glossary = mark ? ({} as Glossary) : await ensureGlossary(lang);
    for (const set of sets) if (wanted(set.id)) await translateSet(lang, set, sources, glossary);
    if (wanted('guide')) await translateGuide(lang, sources, glossary);
    if (!dryRun) saveSources(lang, sources);
    if (requiredPluralForms(lang).length)
      console.log(`${lang}: plurals need ${requiredPluralForms(lang).join(', ')}`);
  }
} catch (err) {
  if (
    err instanceof Anthropic.AuthenticationError ||
    err instanceof Anthropic.PermissionDeniedError
  ) {
    console.error('No access to the Claude API: run `ant auth login`, or set ANTHROPIC_API_KEY.');
    process.exit(1);
  }
  if (err instanceof Anthropic.APIError) {
    console.error(`The Claude API answered ${err.status}: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

if (usage.calls)
  console.log(
    `\n${usage.calls} request(s): ${usage.input} input tokens (${usage.cached} from cache), ${usage.output} output tokens.`,
  );
if (!dryRun && !mark)
  console.log(
    'Next: npm run i18n:check && npm run guide:check. New guide chapters also need their loaders in apps/web/content/guide/index.ts.',
  );
