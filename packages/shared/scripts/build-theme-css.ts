/**
 * Writes the theme CSS the web app imports. Runs before `dev`, `build` and
 * Storybook. The output is generated, never edited by hand.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateThemeCss, themes } from '../src/index';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../../apps/web/styles/themes.generated.css');

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, generateThemeCss(Object.values(themes), themes.home));
console.log(`themes: wrote ${Object.keys(themes).length} themes to ${out}`);
