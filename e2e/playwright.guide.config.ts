import { defineConfig } from '@playwright/test';

/**
 * The guide's screens and clips (docs/plans/guide.md, 5.1), captured from the
 * running app on the guide's demo trip:
 *
 *   npm run guide:seed && npm run guide:capture
 *
 * One long test in story order, because some shots change the trip (Ahmed's
 * choices, a moved boat, a help request). `GUIDE_SHOTS=a,b` captures only
 * those shots, `GUIDE_LOCALES` and `GUIDE_MODES` narrow the variants.
 */
export default defineConfig({
  testDir: './guide',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60 * 60_000,
  reporter: 'list',
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: 'http://localhost:3000/en',
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
