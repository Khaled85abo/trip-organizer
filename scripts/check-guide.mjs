#!/usr/bin/env node
/**
 * Keeps the guide true (docs/plans/guide.md, 7 and 9). Fails when:
 * - a chapter exists in one language and not another, or is missing from content/guide/index.ts;
 * - a language's chapter uses other screens, parts, diagrams or labels than the English one;
 * - a screen was not captured (lib/guide/shots.json), or a part names an anchor it does not have;
 * - a clip was not recorded (lib/guide/clips.json), or a language misses its video or poster;
 * - a captured picture is missing for a language or colour mode;
 * - a screen has no alt text;
 * - a label (`<Ui k>`) is not in the app's messages, so the guide would name a button that moved.
 *
 * Run by `npm run lint`; on its own: `npm run guide:check`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB = new URL('../apps/web/', import.meta.url).pathname;
const CONTENT = join(WEB, 'content/guide');
// Every language with a folder of chapters; English first. A language without
// one shows the English guide (content/guide/index.ts) and is not checked here.
const LOCALES = [
  'en',
  ...readdirSync(CONTENT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'en')
    .map((d) => d.name)
    .sort(),
];
const MODES = ['light', 'dark'];
const DIAGRAMS = new Set(['allergy-flow', 'choice-life', 'roles', 'trip-life', 'partner-scopes']);

const problems = [];
const shots = JSON.parse(readFileSync(join(WEB, 'lib/guide/shots.json'), 'utf8'));
const clipsFile = join(WEB, 'lib/guide/clips.json');
const clips = existsSync(clipsFile) ? JSON.parse(readFileSync(clipsFile, 'utf8')) : {};
const messages = Object.fromEntries(
  LOCALES.map((l) => [l, JSON.parse(readFileSync(join(WEB, `messages/${l}.json`), 'utf8'))]),
);
const index = readFileSync(join(CONTENT, 'index.ts'), 'utf8');

function mdxFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return mdxFiles(path);
    return name.endsWith('.mdx') ? [path] : [];
  });
}

const hasMessage = (locale, key) =>
  typeof key.split('.').reduce((o, part) => o?.[part], messages[locale]) === 'string';

/** What a chapter uses, in order. */
function parse(source) {
  const all = (re) => [...source.matchAll(re)].map((m) => m[1]);
  const screens = [...source.matchAll(/<Screen\b([\s\S]*?)(\/>|>)/g)].map((m) => ({
    id: m[1].match(/\bid="([^"]+)"/)?.[1],
    alt: m[1].match(/\balt="([^"]*)"/)?.[1] ?? '',
  }));
  const clipTags = [...source.matchAll(/<Clip\b([\s\S]*?)\/>/g)].map((m) => ({
    id: m[1].match(/\bid="([^"]+)"/)?.[1],
    alt: m[1].match(/\balt="([^"]*)"/)?.[1] ?? '',
  }));
  return {
    screens,
    clips: clipTags,
    spots: all(/<Spot\s+at="([^"]+)"/g),
    diagrams: all(/<Diagram\s+id="([^"]+)"/g),
    labels: all(/<Ui\s+k="([^"]+)"/g),
    meta: /export const meta = \{[\s\S]*?title:[\s\S]*?tagline:/.test(source),
    // Spots in the order of their screens, for the anchor check.
    blocks: [...source.matchAll(/<Screen\b[\s\S]*?\bid="([^"]+)"[\s\S]*?(?:\/>|<\/Screen>)/g)].map(
      (m) => ({ id: m[1], spots: [...m[0].matchAll(/<Spot\s+at="([^"]+)"/g)].map((s) => s[1]) }),
    ),
  };
}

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

const chapters = new Set(LOCALES.flatMap((l) => [...byLocale[l].keys()]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const chapter of [...chapters].sort()) {
  for (const locale of LOCALES) {
    const doc = byLocale[locale].get(chapter);
    const where = `${locale}/${chapter}`;
    if (!doc) {
      problems.push(`${where}: missing (another language has it)`);
      continue;
    }
    if (!index.includes(`'./${locale}/${chapter}'`))
      problems.push(`${where}: not listed in content/guide/index.ts`);
    if (!doc.meta) problems.push(`${where}: no meta with a title and a tagline`);
    for (const { id, alt } of doc.screens) {
      if (!id) problems.push(`${where}: a <Screen> without an id`);
      else if (!shots[id])
        problems.push(`${where}: screen "${id}" was not captured (npm run guide:capture)`);
      else
        for (const mode of MODES) {
          const file = join(WEB, `public/guide/shots/${locale}/${mode}/${id}.webp`);
          if (!existsSync(file))
            problems.push(`${where}: no ${locale}/${mode} picture for "${id}"`);
        }
      if (alt.trim().length < 20)
        problems.push(`${where}: screen "${id}" needs an alt text that says what it shows`);
    }
    for (const { id, alt } of doc.clips) {
      if (!id) problems.push(`${where}: a <Clip> without an id`);
      else if (!clips[id])
        problems.push(`${where}: clip "${id}" was not recorded (npm run guide:capture)`);
      else
        for (const file of [`${id}.mp4`, `${id}.webm`, `${id}-poster.webp`])
          if (!existsSync(join(WEB, `public/guide/clips/${locale}/${file}`)))
            problems.push(`${where}: no ${locale}/${file} for clip "${id}"`);
      if (alt.trim().length < 20)
        problems.push(`${where}: clip "${id}" needs an alt text that says what happens`);
    }
    for (const { id, spots } of doc.blocks)
      for (const at of spots)
        if (shots[id] && !shots[id].anchors?.[locale]?.[at] && !shots[id].anchors?.en?.[at])
          problems.push(`${where}: screen "${id}" has no anchor "${at}"`);
    for (const id of doc.diagrams)
      if (!DIAGRAMS.has(id)) problems.push(`${where}: unknown diagram "${id}"`);
    for (const key of doc.labels)
      if (!hasMessage(locale, key)) problems.push(`${where}: no message "${key}"`);
  }
  const a = byLocale.en.get(chapter);
  for (const locale of LOCALES.slice(1)) {
    const b = byLocale[locale].get(chapter);
    if (!a || !b) continue;
    const where = `${locale}/${chapter}`;
    if (
      !same(
        a.screens.map((s) => s.id),
        b.screens.map((s) => s.id),
      )
    )
      problems.push(`${where}: shows other screens than English`);
    if (
      !same(
        a.clips.map((c) => c.id),
        b.clips.map((c) => c.id),
      )
    )
      problems.push(`${where}: plays other clips than English`);
    if (!same(a.spots, b.spots)) problems.push(`${where}: numbers other parts than English`);
    if (!same(a.diagrams, b.diagrams)) problems.push(`${where}: uses other diagrams than English`);
    if (!same([...a.labels].sort(), [...b.labels].sort()))
      problems.push(`${where}: names other labels than English`);
  }
}

if (problems.length) {
  console.error(
    `The guide has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join('\n')}`,
  );
  process.exit(1);
}
console.log(
  `Guide: ${chapters.size} chapters in ${LOCALES.join(', ')}, every screen, clip, part and label in place.`,
);
