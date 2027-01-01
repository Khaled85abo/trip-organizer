#!/usr/bin/env node
/**
 * Keeps the guide true (docs/plans/guide.md, 7 and 9). Fails when:
 * - a topic exists in one language and not another, or is missing from content/guide/index.ts;
 * - a language's topic uses other screens, parts, diagrams, notes or labels than the English one,
 *   or has another number of headings (their links are shared);
 * - a topic is not in lib/guide/topics.ts;
 * - a screen is not one of the live screens (content/guide-screens/screens.ts, docs/plans/guide-live-screens.md),
 *   or a part names one it does not have;
 * - a live screen has no recording or no page, names a message that is gone, or is shown nowhere;
 * - the recording holds a text without words in every language, a picture or street that is not kept,
 *   or anything secret;
 * - the invitation email is not the server's own any more, or misses a language (npm run guide:email);
 * - the kept streets hold other layers than the app uses (e2e/guide/streets.ts);
 * - a view's list of words is not what its code uses now (npm run guide:messages);
 * - the pages kept for reading without signal (public/sw.js) do not have their live screens with them;
 * - a screen has no alt text;
 * - a label (`<Ui k>`) is not in the app's messages, so the guide would name a button that moved.
 *
 * Run by `npm run lint`; on its own: `npm run guide:check`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { screens } from '../apps/web/content/guide-screens/screens.ts';
import { demoToken, demoWifi, sameEverywhere, words } from '../apps/web/content/guide/words.ts';
import { keptLayers, layersOf, MAP } from '../e2e/guide/streets.ts';
import { EMAIL_FILE, emailFile } from './guide-email.ts';
import { MESSAGES_FILE, messagesFile, VIEWS } from './guide-messages.ts';

const WEB = new URL('../apps/web/', import.meta.url).pathname;
const CONTENT = join(WEB, 'content/guide');
const RECORDING = join(WEB, 'content/guide-screens/recording.json');
// Every language with a folder of topics; English first. A language without
// one shows the English guide (content/guide/index.ts) and is not checked here.
const LOCALES = [
  'en',
  ...readdirSync(CONTENT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'en')
    .map((d) => d.name)
    .sort(),
];
const DIAGRAMS = new Set([
  'allergy-flow',
  'choice-life',
  'roles',
  'permissions',
  'trip-life',
  'partner-scopes',
]);

const problems = [];
const recording = JSON.parse(readFileSync(RECORDING, 'utf8'));
const messages = Object.fromEntries(
  LOCALES.map((l) => [l, JSON.parse(readFileSync(join(WEB, `messages/${l}.json`), 'utf8'))]),
);
const index = readFileSync(join(CONTENT, 'index.ts'), 'utf8');
const topics = readFileSync(join(WEB, 'lib/guide/topics.ts'), 'utf8');

function mdxFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return mdxFiles(path);
    return name.endsWith('.mdx') ? [path] : [];
  });
}

const hasMessage = (locale, key) =>
  typeof key.split('.').reduce((o, part) => o?.[part], messages[locale]) === 'string';

/** What a topic uses, in order. */
function parse(source) {
  const all = (re) => [...source.matchAll(re)].map((m) => m[1]);
  const screens = [...source.matchAll(/<Screen\b([\s\S]*?)(\/>|>)/g)].map((m) => ({
    id: m[1].match(/\bid="([^"]+)"/)?.[1],
    alt: m[1].match(/\balt="([^"]*)"/)?.[1] ?? '',
  }));
  return {
    screens,
    spots: all(/<Spot\s+at="([^"]+)"/g),
    diagrams: all(/<Diagram\s+id="([^"]+)"/g),
    labels: all(/<Ui\s+k="([^"]+)"/g),
    meta: /export const meta = \{[\s\S]*?title:[\s\S]*?summary:/.test(source),
    headings: all(/^## (.+)$/gm),
    notes: all(/<(GoodToKnow|Important)>/g),
    // Spots in the order of their screens, for the anchor check.
    blocks: [...source.matchAll(/<Screen\b[\s\S]*?\bid="([^"]+)"[\s\S]*?(?:\/>|<\/Screen>)/g)].map(
      (m) => ({ id: m[1], spots: [...m[0].matchAll(/<Spot\s+at="([^"]+)"/g)].map((s) => s[1]) }),
    ),
  };
}

/** The recorder cleans what it heard (e2e/guide/compose.ts); this holds for what is committed. */
const SECRET_KEY = /token|password|secret|signature|privatekey/i;
const SECRET_VALUE =
  /X-Amz-|[?&](token|signature|expires)=|\/files\/|\br:[0-9a-f]{32}\b|data:image/i;
function recordingProblems(value, at, found = []) {
  if (typeof value === 'string') {
    if (SECRET_VALUE.test(value)) found.push(`${at} looks like a secret or a file's address`);
    if (value.startsWith('/guide/') && !existsSync(join(WEB, 'public', value)))
      found.push(`${at}: no file ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => recordingProblems(v, `${at}[${i}]`, found));
  } else if (value && typeof value === 'object') {
    const word = value.$word ?? value.$text;
    if (typeof word === 'string' && !Object.hasOwn(words, word))
      found.push(`${at}: no words for "${word}" in content/guide/words.ts`);
    if (typeof value.default === 'string' && !sameEverywhere.includes(value.default))
      found.push(`${at}: "${value.default}" would stay in English in every language`);
    for (const [k, v] of Object.entries(value)) {
      // But for the demo trip's invented Wi-Fi, which the guide shows on purpose, and a link's stand-in.
      if (SECRET_KEY.test(k) && v && v !== demoWifi.password && v !== demoToken)
        found.push(`${at}.${k} looks like a secret`);
      recordingProblems(v, `${at}.${k}`, found);
    }
  }
  return found;
}

/** The keys of the app's messages a live screen's steps and parts name. */
function* messageKeys(value) {
  if (typeof value === 'string') {
    if (/^[a-zA-Z]+(\.\w+)+$/.test(value)) yield value;
  } else if (value && typeof value === 'object')
    for (const [k, v] of Object.entries(value))
      if (k !== 'css' && k !== 'plain') yield* messageKeys(v);
}

for (const [name, answer] of Object.entries(recording.answers))
  for (const p of recordingProblems(answer.body, name)) problems.push(`recording.json: ${p}`);
for (const [id, screen] of Object.entries(screens)) {
  const where = `screens.ts, "${id}"`;
  const { open, scroll, parts, view } = screen;
  for (const key of messageKeys({ open, scroll, parts }))
    for (const locale of LOCALES)
      if (!hasMessage(locale, key)) problems.push(`${where}: no ${locale} message "${key}"`);
  if (!existsSync(join(VIEWS, `${view}/[id]/page.tsx`)))
    problems.push(`${where}: no page in ${relative(WEB, VIEWS)}/${view}`);
  const recorded = recording.screens[id];
  if (!recorded) problems.push(`${where}: not recorded (npm run guide:record)`);
  else {
    const { answers, ...rest } = recorded;
    for (const p of recordingProblems(rest, id)) problems.push(`recording.json: ${p}`);
    for (const name of answers)
      if (!recording.answers[name]) problems.push(`recording.json, "${id}": no answer ${name}`);
  }
}
for (const id of Object.keys(recording.screens))
  if (!screens[id]) problems.push(`recording.json: "${id}" is not in screens.ts`);
// But for its spaces: versions of Node write other ones into dates ("11 – 12 June", "2027 г.").
const closed = (text) => text.replace(/\s+/g, '');
if (closed(readFileSync(EMAIL_FILE, 'utf8')) !== closed(emailFile()))
  problems.push('invitation.json: not what the server sends now (npm run guide:email)');
const { vector_layers } = JSON.parse(readFileSync(join(MAP, 'streets.json'), 'utf8'));
if (vector_layers?.map((l) => l.id).join() !== keptLayers.join())
  problems.push('public/guide/map: the map uses other layers now (npm run guide:record)');
for (const file of readdirSync(MAP, { recursive: true }).filter((f) => /\d+\/\d+\.pbf$/.test(f)))
  for (const { name } of layersOf(readFileSync(join(MAP, file))))
    if (!keptLayers.includes(name))
      problems.push(
        `public/guide/map/${file}: "${name}" is not used (npx tsx e2e/guide/streets.ts)`,
      );
if (readFileSync(MESSAGES_FILE, 'utf8') !== messagesFile())
  problems.push('messages.json: a view uses other words than it lists (npm run guide:messages)');

const byLocale = Object.fromEntries(
  LOCALES.map((locale) => {
    const dir = join(CONTENT, locale);
    return [
      locale,
      new Map(
        mdxFiles(dir).map((file) => [relative(dir, file), parse(readFileSync(file, 'utf8'))]),
      ),
    ];
  }),
);

const files = new Set(LOCALES.flatMap((l) => [...byLocale[l].keys()]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const file of files) {
  const slug = file.replace(/^.*\/|\.mdx$/g, '');
  if (!new RegExp(`^ {8}'?${slug}'?: \\{`, 'm').test(topics))
    problems.push(`${file}: not listed in lib/guide/topics.ts`);
}

const shown = new Set();
for (const file of [...files].sort()) {
  for (const locale of LOCALES) {
    const doc = byLocale[locale].get(file);
    const where = `${locale}/${file}`;
    if (!doc) {
      problems.push(`${where}: missing (another language has it)`);
      continue;
    }
    if (!index.includes(`'./${locale}/${file}'`))
      problems.push(`${where}: not listed in content/guide/index.ts`);
    // A heading is a plain line: its words are read for "On this page" and the search.
    for (const heading of doc.headings)
      if (/[<{]/.test(heading)) problems.push(`${where}: "${heading}" must be plain text`);
    if (!doc.meta) problems.push(`${where}: no meta with a title and a summary`);
    for (const { id, alt } of doc.screens) {
      if (!id) problems.push(`${where}: a <Screen> without an id`);
      else if (!screens[id])
        problems.push(`${where}: "${id}" is not in content/guide-screens/screens.ts`);
      shown.add(id);
      if (alt.trim().length < 20)
        problems.push(`${where}: screen "${id}" needs an alt text that says what it shows`);
    }
    for (const { id, spots } of doc.blocks) {
      for (const at of spots)
        if (screens[id] && !screens[id].parts?.[at])
          problems.push(`${where}: screen "${id}" has no part "${at}"`);
    }
    for (const id of doc.diagrams)
      if (!DIAGRAMS.has(id)) problems.push(`${where}: unknown diagram "${id}"`);
    for (const key of doc.labels)
      if (!hasMessage(locale, key)) problems.push(`${where}: no message "${key}"`);
  }
  const a = byLocale.en.get(file);
  for (const locale of LOCALES.slice(1)) {
    const b = byLocale[locale].get(file);
    if (!a || !b) continue;
    const where = `${locale}/${file}`;
    if (
      !same(
        a.screens.map((s) => s.id),
        b.screens.map((s) => s.id),
      )
    )
      problems.push(`${where}: shows other screens than English`);
    if (!same(a.spots, b.spots)) problems.push(`${where}: numbers other parts than English`);
    if (!same(a.diagrams, b.diagrams)) problems.push(`${where}: uses other diagrams than English`);
    if (!same(a.notes, b.notes)) problems.push(`${where}: has other notes than English`);
    if (a.headings.length !== b.headings.length)
      problems.push(`${where}: has ${b.headings.length} headings, English ${a.headings.length}`);
    if (!same([...a.labels].sort(), [...b.labels].sort()))
      problems.push(`${where}: names other labels than English`);
  }
}

for (const id of Object.keys(screens))
  if (!shown.has(id)) problems.push(`screens.ts, "${id}": no topic shows it`);

// The service worker cannot import the list of screens, so it has its own.
const worker = readFileSync(join(WEB, 'public/sw.js'), 'utf8');
const listed = (name) => {
  const list = new RegExp(`const ${name} = \\[([^\\]]*)\\]`).exec(worker)?.[1] ?? '';
  return [...list.matchAll(/'([^'\n]+)'/g)].map((m) => m[1]);
};
const topicsAhead = new Set(listed('GUIDE_AHEAD').map((page) => page.slice(1)));
const wanted = Object.entries(screens)
  .filter(([, screen]) => topicsAhead.has(screen.for))
  .map(([id, screen]) => `${screen.view}/${id}`);
if (!topicsAhead.size || !same([...wanted].sort(), listed('GUIDE_SCREENS_AHEAD').sort()))
  problems.push(
    `public/sw.js: GUIDE_SCREENS_AHEAD should be what the topics of GUIDE_AHEAD show: ${wanted.join(', ')}`,
  );

if (problems.length) {
  console.error(
    `The guide has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`,
  );
  process.exit(1);
}
console.log(
  `Guide: ${files.size} topics in ${LOCALES.join(', ')}, every screen, part and label in place.`,
);
