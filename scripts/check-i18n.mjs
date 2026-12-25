#!/usr/bin/env node
/**
 * i18n check (docs/06-architecture.md#internationalization, docs/plans/languages.md):
 * every catalogue is a shipped language, so in the app's messages, the
 * server's emails and notices, and the sign-in pages' own lines, every key of
 * the English catalogue exists in each language, nothing is empty or unknown,
 * and each message keeps English's placeholders and tags. App messages must be
 * valid ICU, and in languages with more than the two plural forms one/other,
 * every plural covers all of them as Intl.PluralRules gives them (six in
 * Arabic: zero, one, two, few, many, other). In one/other languages a message
 * may let `other` cover one ("At 3 of # steps").
 *
 * Translations made from English that has changed since are listed as a note
 * (`npm run i18n:translate` brings them up to date); they do not fail the check.
 */
import {
  languagesIn,
  loadCatalogue,
  loadSources,
  sets,
  staleKeys,
  validateMessage,
} from './i18n/catalogues.mjs';

const errors = [];
const notes = [];
const shipped = languagesIn(sets[0]);

for (const set of sets) {
  const reference = loadCatalogue(set, 'en');
  const languages = languagesIn(set);
  for (const lang of shipped)
    if (!languages.includes(lang)) errors.push(`${lang}: no catalogue for ${set.label}`);
  for (const lang of languages) {
    if (!shipped.includes(lang))
      errors.push(`${lang}: ${set.label} has a catalogue, the app has none`);
    const messages = loadCatalogue(set, lang);
    for (const key of reference.keys())
      if (!messages.has(key)) errors.push(`${lang}: missing "${key}" (${set.label})`);
    for (const [key, value] of messages) {
      if (!reference.has(key)) {
        errors.push(`${lang}: "${key}" is not in English (${set.label})`);
        continue;
      }
      for (const problem of validateMessage(lang, value, reference.get(key), set.syntax))
        errors.push(`${lang}: "${key}" ${problem} (${set.label})`);
    }
    if (lang === 'en') continue;
    const stale = staleKeys(loadSources(lang), set.id, reference);
    if (stale.length)
      notes.push(`${lang}: ${stale.length} translation(s) of changed English in ${set.label}`);
  }
}

if (notes.length)
  console.warn(`${notes.join('\n')}\n(npm run i18n:translate -- <language> updates them)\n`);
if (errors.length) {
  console.error(errors.slice(0, 200).join('\n'));
  if (errors.length > 200) console.error(`… and ${errors.length - 200} more`);
  console.error(`\ni18n: ${errors.length} problem(s).`);
  process.exit(1);
}
const keys = sets.map((s) => `${loadCatalogue(s, 'en').size} ${s.id}`).join(', ');
console.log(`i18n: ok (${shipped.join(', ')}; ${keys} keys)`);
