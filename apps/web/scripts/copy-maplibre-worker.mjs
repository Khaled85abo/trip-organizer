/**
 * MapLibre starts its tile worker from a file next to its own script, which
 * the bundler does not copy. This puts the installed version's worker in
 * public/vendor (gitignored), and the map points MapLibre at it. Runs before
 * `dev` and `build`.
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const source = require.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs');
const target = join(
  dirname(fileURLToPath(import.meta.url)),
  '../public/vendor/maplibre-gl-worker.mjs',
);
mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log(`maplibre worker: ${require('maplibre-gl/package.json').version}`);
