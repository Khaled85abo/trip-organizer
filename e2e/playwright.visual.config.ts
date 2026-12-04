import { defineConfig, devices } from '@playwright/test';

/**
 * Storybook visual regression and accessibility (docs/06-architecture.md#testing):
 * every story in every theme × light/dark × LTR/RTL, with reduced motion so
 * screenshots are stable. Build Storybook first: `npm run storybook:build`.
 *
 * Baselines are per platform. A missing baseline is written on first run;
 * commit the Linux ones from CI.
 */
export default defineConfig({
  testDir: './visual',
  fullyParallel: true,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  updateSnapshots: 'missing',
  snapshotPathTemplate: '{testDir}/__screenshots__/{platform}/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled' } },
  use: {
    baseURL: 'http://localhost:6007',
    ...devices['Desktop Chrome'],
    viewport: { width: 900, height: 700 },
  },
  webServer: {
    command: 'node ../tools/serve-static.mjs ../apps/web/storybook-static 6007',
    url: 'http://localhost:6007/index.json',
    reuseExistingServer: !process.env.CI,
  },
});
