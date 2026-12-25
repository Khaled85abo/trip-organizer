#!/usr/bin/env node
/**
 * Fails when a production dependency has a high or critical advisory that is
 * not accepted, with a reason, in scripts/audit-allowlist.json
 * (docs/plans/security-review.md, S10 and S21). Advisories are matched by URL,
 * so a new advisory against an accepted package still fails.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const allowlist = JSON.parse(
  readFileSync(new URL('./audit-allowlist.json', import.meta.url), 'utf8'),
);
const accepted = new Set(allowlist.advisories.map((a) => a.url));

let output;
try {
  output = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
} catch (err) {
  // npm audit exits non-zero whenever it finds anything; the report is still on stdout.
  output = err.stdout;
  if (!output) throw err;
}

const { vulnerabilities = {} } = JSON.parse(output);
const open = new Map();
const seen = new Set();
for (const [name, entry] of Object.entries(vulnerabilities)) {
  for (const via of entry.via) {
    // A string names another vulnerable package; its own advisories are listed there.
    if (typeof via !== 'object' || !['high', 'critical'].includes(via.severity)) continue;
    seen.add(via.url);
    if (!accepted.has(via.url))
      open.set(via.url, `${via.severity} ${name}: ${via.title} ${via.url}`);
  }
}

const stale = [...accepted].filter((url) => !seen.has(url));
if (stale.length)
  console.log(
    `audit: fixed now, remove from scripts/audit-allowlist.json:\n  ${stale.join('\n  ')}`,
  );
if (open.size) {
  console.error(
    `audit: ${open.size} high or critical advisor${open.size === 1 ? 'y' : 'ies'} in production dependencies:\n  ${[...open.values()].join('\n  ')}\nUpgrade, or accept it in scripts/audit-allowlist.json with the reason it cannot reach the app.`,
  );
  process.exit(1);
}
console.log(`audit: ok (${seen.size} accepted, none open)`);
