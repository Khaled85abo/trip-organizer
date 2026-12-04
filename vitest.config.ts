import { defineConfig } from 'vitest/config';

/**
 * Unit tests across the workspace. The Cloud Code permission tests start a real
 * Parse Server and run separately: `npm run test:permissions`.
 */
export default defineConfig({
  test: {
    projects: ['packages/shared', 'apps/web', 'tools/eslint'],
  },
});
