import { defineConfig } from 'tsup';

/** Bundles the server and the shared package into dist/ for the Docker image. */
export default defineConfig({
  entry: { index: 'src/index.ts', worker: 'src/worker/index.ts' },
  format: ['esm'],
  target: 'node24',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@trip-organizer/shared'],
});
