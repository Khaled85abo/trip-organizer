#!/usr/bin/env node
/**
 * i18n check (docs/06-architecture.md#internationalization, docs/plans/languages.md):
 * every catalogue in apps/web/messages is a shipped language, so every key of
 * en.json exists in each of them, no message is empty or unknown, every
 * message is valid ICU, and in languages with more than the two plural forms
 * one/other, every plural covers all of them as Intl.PluralRules gives them
 * (six in Arabic: zero, one, two, few, many, other). In one/other languages a
 * message may let `other` cover one ("At 3 of # steps").
 */
import { readdirSync, readFileSync } from 'node:fs';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

const dir = new URL('../apps/web/messages/', import.meta.url);
const languages = readdirSync(dir)
  .filter((f) => /^[a-z]{2,3}\.json$/.test(f))
  .map((f) => f.replace('.json', ''));

const load = (lang) => JSON.parse(readFileSync(new URL(`${lang}.json`, dir), 'utf8'));
const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );

function pluralCategories(ast, found = []) {
  for (const el of ast) {
    if (el.type === TYPE.plural) {
      // Ordinals (selectordinal) follow other rules; this app uses cardinals only.
      if (el.pluralType !== 'ordinal') found.push(Object.keys(el.options));
      for (const opt of Object.values(el.options)) pluralCategories(opt.value, found);
    } else if (el.type === TYPE.select) {
      for (const opt of Object.values(el.options)) pluralCategories(opt.value, found);
    } else if (el.type === TYPE.tag) {
      pluralCategories(el.children, found);
    }
  }
  return found;
}

// zero, one and two may also be written as exact matches (=0, =1, =2).
const exact = { zero: '=0', one: '=1', two: '=2' };

const errors = [];
const catalogues = Object.fromEntries(languages.map((l) => [l, new Map(flatten(load(l)))]));
const reference = catalogues.en;

for (const [lang, messages] of Object.entries(catalogues)) {
  const forms = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
  const needed = forms.length > 2 ? forms : [];
  for (const key of reference.keys()) {
    if (!messages.has(key)) errors.push(`${lang}: missing "${key}"`);
  }
  for (const [key, value] of messages) {
    if (!reference.has(key)) errors.push(`${lang}: "${key}" is not in en.json`);
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${lang}: "${key}" is empty`);
      continue;
    }
    let ast;
    try {
      ast = parse(value);
    } catch (err) {
      errors.push(`${lang}: "${key}" is not valid ICU (${err.message})`);
      continue;
    }
    for (const categories of pluralCategories(ast)) {
      const missing = needed.filter(
        (c) => !categories.includes(c) && !categories.includes(exact[c]),
      );
      if (missing.length) errors.push(`${lang}: "${key}" lacks plural forms ${missing.join(', ')}`);
    }
  }
}

if (errors.length) {
  console.error(errors.slice(0, 200).join('\n'));
  if (errors.length > 200) console.error(`… and ${errors.length - 200} more`);
  console.error(`\ni18n: ${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`i18n: ok (${languages.join(', ')}; ${reference.size} keys)`);
