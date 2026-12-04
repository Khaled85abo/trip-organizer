#!/usr/bin/env node
/**
 * i18n check (docs/06-architecture.md#internationalization): every key exists
 * in every shipped language, no message is empty, every message is valid ICU,
 * and Arabic plurals cover all six forms once ar.json exists.
 */
import { existsSync, readFileSync } from 'node:fs';
import { parse, TYPE } from '@formatjs/icu-messageformat-parser';

const dir = new URL('../apps/web/messages/', import.meta.url);
const required = ['en', 'sv'];
const optional = ['ar'];
const ARABIC_PLURALS = ['zero', 'one', 'two', 'few', 'many', 'other'];

const load = (lang) => JSON.parse(readFileSync(new URL(`${lang}.json`, dir), 'utf8'));
const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );

function pluralCategories(ast, found = []) {
  for (const el of ast) {
    if (el.type === TYPE.plural) {
      found.push(Object.keys(el.options));
      for (const opt of Object.values(el.options)) pluralCategories(opt.value, found);
    } else if (el.type === TYPE.select) {
      for (const opt of Object.values(el.options)) pluralCategories(opt.value, found);
    } else if (el.type === TYPE.tag) {
      pluralCategories(el.children, found);
    }
  }
  return found;
}

const errors = [];
const catalogues = Object.fromEntries(
  [...required, ...optional.filter((l) => existsSync(new URL(`${l}.json`, dir)))].map((l) => [
    l,
    new Map(flatten(load(l))),
  ]),
);
const reference = catalogues.en;

for (const [lang, messages] of Object.entries(catalogues)) {
  const mustBeComplete = required.includes(lang);
  for (const key of reference.keys()) {
    if (!messages.has(key) && mustBeComplete) errors.push(`${lang}: missing "${key}"`);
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
    if (lang === 'ar') {
      for (const categories of pluralCategories(ast)) {
        // zero, one and two may also be written as exact matches (=0, =1, =2).
        const exact = { zero: '=0', one: '=1', two: '=2' };
        const missing = ARABIC_PLURALS.filter(
          (c) => !categories.includes(c) && !categories.includes(exact[c]),
        );
        if (missing.length) errors.push(`ar: "${key}" lacks plural forms ${missing.join(', ')}`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\ni18n: ${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`i18n: ok (${Object.keys(catalogues).join(', ')}; ${reference.size} keys)`);
