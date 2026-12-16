import { expect, test } from '@playwright/test';
import { expectAccessible, setCookie } from './helpers';

/**
 * The guide (docs/plans/guide.md, 9): public pages, readable without signing
 * in, in English and Swedish, light and dark, and in pseudo-RTL; axe on each
 * kind of page. The captures and the words are checked by `npm run guide:check`.
 */
test.describe('the guide', () => {
  test('opens without signing in and leads to the story', async ({ page }) => {
    await page.goto('/en/guide');
    await expect(page.getByRole('heading', { level: 1, name: 'The guide' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: /I'm going on a trip/ }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: "Ahmed's weekend on Sandhamn" }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('a story chapter shows its screens with their numbered parts, and leads on', async ({
    page,
  }) => {
    await page.goto('/en/guide/story/tell-them-once');
    await expect(page.getByRole('heading', { level: 1, name: 'Tell them once' })).toBeVisible();
    const parts = page.getByRole('list', { name: 'On this screen' }).first();
    await expect(parts.getByRole('listitem')).toHaveCount(2);
    await expect(
      page.getByRole('img', { name: /What you share on this trip/ }).first(),
    ).toBeVisible();
    // Labels come from the app's own messages.
    await expect(
      page.getByText('What you share on this trip', { exact: true }).first(),
    ).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: /Things that need you/ }).click();
    await expect(page).toHaveURL(/\/en\/guide\/story\/things-that-need-you$/);
  });

  test('an organizer step in Swedish, in dark mode', async ({ page }) => {
    await setCookie(page, 'to_mode', 'dark');
    await page.goto('/sv/guide/organizer/partners');
    await expect(page.getByRole('heading', { level: 1, name: 'Ta in partner' })).toBeVisible();
    // The dark capture is the one shown.
    const dark = page.locator('img.guide-shot-dark').first();
    await expect(dark).toBeVisible();
    await expect(dark).toHaveAttribute('src', '/guide/shots/sv/dark/partners.webp');
    await expectAccessible(page);
  });

  test('mirrors in pseudo-RTL', async ({ page }) => {
    await page.goto('/en-XB/guide/partner');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
  });
});
