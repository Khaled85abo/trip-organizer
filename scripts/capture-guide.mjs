#!/usr/bin/env node
/**
 * Captures the guide's screens and clips in every language (docs/plans/guide.md, 5.1):
 *
 *   npm run guide:seed && npm run guide:capture
 *
 * The stages of e2e/guide run in order. Within a stage that only reads the
 * trip, the languages are captured side by side, each process writing its part
 * of the manifest; the parts are merged into apps/web/lib/guide/shots.json.
 * The rest changes what other screens show, so it runs alone.
 *
 * GUIDE_LOCALES, GUIDE_MODES, GUIDE_SHOTS and GUIDE_CLIPS narrow a run;
 * GUIDE_STAGE runs one stage. GUIDE_JOBS sets how many languages run at once (4).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PARTS = join(ROOT, 'e2e/guide/.parts');
const MANIFEST = join(ROOT, 'apps/web/lib/guide/shots.json');
const LOCALES =
  process.env.GUIDE_LOCALES?.split(',') ??
  readdirSync(join(ROOT, 'apps/web/content/guide'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
const JOBS = Number(process.env.GUIDE_JOBS ?? 4);
const failures = [];

function run(name, title, env) {
  return new Promise((resolve) => {
    const child = spawn(
      'npx',
      [
        'playwright',
        'test',
        '--config',
        'e2e/playwright.guide.config.ts',
        '-g',
        title,
        '--output',
        `test-results/guide-${name}`,
      ],
      { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => {
      const bad = out.split('\n').filter((l) => /✘ |not on screen|\(once\)|\(after\)/.test(l));
      const done = (out.match(/ ✓ (?!\s*\d+ )/g) ?? []).length;
      console.log(`${name}: ${done} captured${bad.length ? `, ${bad.length} to look at` : ''}`);
      for (const l of bad) console.log(`  ${l.trim()}`);
      if (code) {
        failures.push(name);
        if (!bad.length) console.log(out.split('\n').slice(-25).join('\n'));
      }
      resolve();
    });
  });
}

/** One queue of languages, so a slow one does not hold up the others. */
async function sideBySide(stage) {
  const queue = [...LOCALES];
  await Promise.all(
    Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
      for (let l = queue.shift(); l; l = queue.shift())
        await run(`${stage}-${l}`, 'capture the guide', {
          GUIDE_STAGE: stage,
          GUIDE_LOCALES: l,
          GUIDE_PART: `${stage}-${l}`,
        });
    }),
  );
}

function merge() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  for (const file of readdirSync(PARTS)) {
    const part = JSON.parse(readFileSync(join(PARTS, file), 'utf8'));
    for (const [id, entry] of Object.entries(part))
      manifest[id] = { ...entry, anchors: { ...manifest[id]?.anchors, ...entry.anchors } };
  }
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
}

rmSync(PARTS, { recursive: true, force: true });
mkdirSync(PARTS, { recursive: true });
const stage = process.env.GUIDE_STAGE;
const wanted = (s) => !stage || stage === s;
await run('sessions', 'sign in the cast', {});
if (wanted('before')) await sideBySide('before');
if (wanted('after')) await sideBySide('after');
if (wanted('serial'))
  await run('serial', 'capture the guide', {
    GUIDE_STAGE: 'serial',
    GUIDE_LOCALES: LOCALES.join(','),
    GUIDE_PART: 'serial',
  });
if (wanted('clips') && process.env.GUIDE_CLIPS !== 'none')
  await run('clips', 'record the clips', { GUIDE_LOCALES: LOCALES.join(',') });
if (wanted('archived')) {
  await sideBySide('archived');
  await run('reopen', 'reopen the trip', { GUIDE_STAGE: 'reopen' });
}
merge();
if (failures.length) {
  console.error(`Failed: ${failures.join(', ')}`);
  process.exit(1);
}
