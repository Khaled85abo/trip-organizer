#!/usr/bin/env node
/**
 * CSS counterpart of the logical-properties ESLint rule: physical properties
 * in hand-written CSS do not mirror in RTL. Run by `npm run lint`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const dirs = ['apps/web/styles', 'apps/web/components', 'apps/web/app', 'infra/keycloak/themes'];
const ignore = /(themes\.generated|tokens)\.css$/;

const checks = [
  [
    /(^|[\s;{])(margin|padding|border|scroll-margin|scroll-padding)-(left|right)\b/,
    'use -inline-start / -inline-end',
  ],
  [/(^|[\s;{])(left|right)\s*:/, 'use inset-inline-start / inset-inline-end'],
  [/text-align\s*:\s*(left|right)\b/, 'use text-align: start / end'],
  [/float\s*:\s*(left|right)\b/, 'use float: inline-start / inline-end'],
  [/border-(top|bottom)-(left|right)-radius/, 'use border-start-start-radius and friends'],
];

function* cssFiles(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* cssFiles(path);
    else if (path.endsWith('.css') && !ignore.test(path)) yield path;
  }
}

let problems = 0;
for (const dir of dirs) {
  for (const file of cssFiles(join(root, dir))) {
    readFileSync(file, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        for (const [pattern, hint] of checks) {
          if (pattern.test(line)) {
            problems++;
            console.error(`${relative(root, file)}:${i + 1}  ${line.trim()}  → ${hint}`);
          }
        }
      });
  }
}
if (problems) {
  console.error(
    `\n${problems} physical CSS propert${problems === 1 ? 'y' : 'ies'}: these do not mirror in RTL.`,
  );
  process.exit(1);
}
console.log('logical CSS: ok');
