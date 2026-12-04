import { defineConfig } from 'vitest/config';

/**
 * Cloud Code integration and permission tests: a real Parse Server against an
 * in-memory MongoDB (docs/06-architecture.md#testing). Each file gets its own
 * database and server; files run in separate processes.
 */
export default defineConfig({
  test: {
    name: 'server',
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
    hookTimeout: 120_000,
    pool: 'forks',
  },
});
