import { defineConfig } from '@playwright/test';

/**
 * The recording behind the guide's live screens
 * (docs/plans/guide-live-screens.md), heard from the running app on the
 * guide's demo trip:
 *
 *   npm run guide:seed && npm run guide:record
 *
 * One long test in story order, because some acts change the trip (Ahmed's
 * choices, a moved boat, a help request). `GUIDE_SCREENS=a,b` records only
 * those screens; `GUIDE_KEEP=1` composes again from what was heard last.
 */
export default defineConfig({
  testDir: './guide',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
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
