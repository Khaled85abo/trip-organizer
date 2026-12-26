import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { expectAccessible, setCookie } from './helpers';

/**
 * The guide (docs/plans/guide.md, 9): public pages, readable without signing
 * in, light and dark, on a phone and mirrored; axe on each kind of page. The
 * captures and the words are checked by `npm run guide:check`.
 */
test.describe('the guide', () => {
  test('opens without signing in and leads to a role’s topics', async ({ page }) => {
    await page.goto('/en/guide');
    await expect(page.getByRole('heading', { level: 1, name: 'The guide' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: /^For members/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'For members' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'During the trip' })).toBeVisible();
    await expectAccessible(page);
  });

  test('finds a topic by any of its words', async ({ page }) => {
    await page.goto('/en/guide');
    const search = page.getByRole('searchbox', { name: 'Search the guide' });
    await search.fill('quiet hours');
    const results = page.getByRole('search').getByRole('link');
    await expect(results.first()).toContainText('Changes and notifications');
    await expect(page.getByRole('status')).toHaveText(/^\d+ results?$/);
    await expectAccessible(page);
    await search.fill('zeppelin');
    await expect(page.getByRole('status')).toHaveText('Nothing found. Try another word.');
    await search.fill('quiet hours');
    await results.first().click();
    // Straight to the heading that says it.
    await expect(page).toHaveURL(/\/en\/guide\/member\/notifications#section-\d$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Quiet hours' })).toBeInViewport();
  });

  test('a topic says where it is in the app, shows the screens and leads on', async ({ page }) => {
    await page.goto('/en/guide/member/needs');
    await expect(page.getByRole('heading', { level: 1, name: 'Share your needs' })).toBeVisible();
    // The way there, by the app's own labels.
    await expect(page.getByText('Where to find it')).toBeVisible();
    await expect(page.getByText('Dietary preferences', { exact: true })).toBeVisible();
    const parts = page.getByRole('list', { name: 'On this screen' }).first();
    await expect(parts.getByRole('listitem').first()).toBeVisible();
    await expect(
      page.getByRole('img', { name: /What you share on this trip/ }).first(),
    ).toBeVisible();
    await expectAccessible(page);
    await page
      .getByRole('navigation', { name: 'For members' })
      .getByRole('link', { name: /Next/ })
      .click();
    await expect(page).toHaveURL(/\/en\/guide\/member\/todos$/);
  });

  test('says who can do what, in Swedish and in dark mode', async ({ page }) => {
    await setCookie(page, 'to_mode', 'dark');
    await page.goto('/sv/guide/organizer/people');
    const table = page.getByRole('table');
    await expect(table.getByRole('columnheader', { name: 'Gruppguide' })).toBeVisible();
    await expect(
      table
        .getByRole('row', { name: /Ändra planen/ })
        .getByRole('cell')
        .first(),
    ).toHaveText('Nej');
    // The dark capture is the one shown.
    const dark = page.locator('img.guide-shot-dark').first();
    await expect(dark).toBeVisible();
    await expect(dark).toHaveAttribute('src', '/guide/shots/sv/dark/people.webp');
    await expectAccessible(page);
  });

  test('shows the app’s own screen in the reader’s language, without the server', async ({
    page,
  }) => {
    const reached: string[] = [];
    page.on('request', (r) => {
      if (/\/parse(\/|$)/.test(new URL(r.url()).pathname)) reached.push(r.url());
    });
    await page.goto('/de/guide/member/packing');
    const phone = page.locator('.guide-live');
    await phone.scrollIntoViewIfNeeded();
    await expect(phone).toHaveAttribute('data-state', 'ready');
    await expect(phone).toHaveRole('img');
    // The app's words, and the demo trip's.
    const app = page.frameLocator('.guide-live iframe');
    await expect(app.getByText('Kleidung, die nass werden darf')).toBeVisible();
    await expect(app.getByText('Kick-off auf Sandhamn', { exact: true }).last()).toBeVisible();
    expect(reached).toEqual([]);
    await expectAccessible(page);
  });

  test('every live screen’s recording still answers what the screen asks', async ({ page }) => {
    // A failure here means that the app asks the server something new: `npm run guide:record`.
    const recordings = resolve(import.meta.dirname, '../../apps/web/content/guide-screens');
    const ids = readdirSync(recordings).map((file) => file.replace(/\.json$/, ''));
    expect(ids).toContain('packing');
    for (const id of ids) {
      await page.goto(`/en/guide-screen/${id}`);
      await expect(page.locator('html[data-guide-screen="ready"]')).toBeAttached();
      const replay = await page.evaluate(
        () => (window as Window & { guideReplay?: { unanswered: string[] } }).guideReplay,
      );
      expect(replay?.unanswered, id).toEqual([]);
    }
  });

  test('only the guide’s own screens may be framed, and only by the app', async ({ request }) => {
    const headers = async (path: string) => (await request.get(path)).headers();
    const live = await headers('/en/guide-screen/packing');
    expect(live['x-frame-options']).toBe('SAMEORIGIN');
    expect(live['content-security-policy']).toContain("frame-ancestors 'self'");
    for (const path of ['/en/sign-in', '/en/guide/member/packing']) {
      const page = await headers(path);
      expect(page['x-frame-options'], path).toBe('DENY');
      expect(page['content-security-policy'], path).toContain("frame-ancestors 'none'");
    }
  });

  test('changes language on the same page', async ({ page }) => {
    await page.goto('/en/guide/member/offline');
    await page.locator('summary').click();
    const languages = page.getByRole('navigation', { name: 'Language' });
    await expect(languages.getByRole('link')).toHaveCount(10);
    await expectAccessible(page);
    await languages.getByRole('link', { name: 'العربية' }).click();
    await expect(page).toHaveURL(/\/ar\/guide\/member\/offline$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(languages).toBeHidden();
  });

  test('keeps the addresses of the first guide', async ({ page }) => {
    await page.goto('/en/guide/story/choosing-lunch');
    await expect(page).toHaveURL(/\/en\/guide\/member\/meals$/);
    await page.goto('/sv/guide/story');
    await expect(page).toHaveURL(/\/sv\/guide\/member$/);
  });

  test('fits a small phone, mirrored', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/en-XB/guide/partner/guests');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectAccessible(page);
    const wider = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(wider).toBe(false);
  });
});
