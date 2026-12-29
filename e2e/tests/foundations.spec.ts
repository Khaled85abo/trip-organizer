import { expect, test } from '@playwright/test';
import {
  enterSignInCode,
  expectAccessible,
  mailboxMark,
  newcomer,
  setCookie,
  signIn,
} from './helpers';

/**
 * Phase 1 definition of done (docs/09-roadmap.md): a developer signs in (now
 * with a code sent by email) and sees an empty trip list in both themes, both
 * languages and pseudo-RTL.
 */
test.describe('Phase 1 foundations', () => {
  test('a user signs in with an emailed code and sees an empty trip list', async ({ page }) => {
    // Each sign-in step passes axe, then the code from the email signs in.
    await page.goto('/en/sign-in');
    await expectAccessible(page);
    await page.getByLabel('Your email').fill(newcomer.email);
    const mark = await mailboxMark(page, newcomer.email);
    await page.getByRole('button', { name: 'Send me a code' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
    await expectAccessible(page);
    await enterSignInCode(page, newcomer.email, mark);
    await page.waitForURL('**/en/trips');
    await expect(page.getByRole('heading', { level: 1, name: 'Your trips' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'No trips yet' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expectAccessible(page);
  });

  test('the trip list in Swedish', async ({ page }) => {
    await signIn(page, newcomer);
    await page.goto('/sv/trips');
    await expect(page.locator('html')).toHaveAttribute('lang', 'sv');
    await expect(page.getByRole('heading', { level: 1, name: 'Dina resor' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Inga resor än' })).toBeVisible();
    await expectAccessible(page);
  });

  test('the trip list in pseudo-RTL mirrors the layout', async ({ page }) => {
    await signIn(page, newcomer);
    await page.goto('/en-XB/trips');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { name: 'No trips yet' })).toBeVisible();
    // The brand sits at the inline start: on the right in RTL.
    const brand = await page.getByRole('link', { name: 'Trip Organizer' }).boundingBox();
    const width = page.viewportSize()!.width;
    expect(brand!.x + brand!.width / 2).toBeGreaterThan(width / 2);
    await expectAccessible(page);
  });

  for (const [theme, mode, background] of [
    ['archipelago', 'light', 'rgb(234, 243, 251)'],
    ['winter-aurora', 'dark', 'rgb(11, 16, 38)'],
  ] as const) {
    test(`the trip list in the ${theme} theme (${mode})`, async ({ page }) => {
      await signIn(page, newcomer);
      await setCookie(page, 'to_preview_theme', theme);
      await setCookie(page, 'to_mode', mode);
      await page.goto('/en/trips');
      const scope = page.locator(`[data-theme="${theme}"]`).first();
      await expect(scope).toHaveAttribute('data-mode', mode);
      await expect(scope).toHaveCSS('background-color', background);
      await expect(page.getByRole('heading', { name: 'No trips yet' })).toBeVisible();
      await expectAccessible(page);
    });
  }

  test('reduced motion turns the ambient layer off', async ({ page }) => {
    await signIn(page, newcomer);
    await setCookie(page, 'to_preview_theme', 'winter-aurora');
    await page.goto('/en/trips');
    await expect(page.getByTestId('ambient-layer')).toHaveCount(1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.getByTestId('ambient-layer')).toHaveCount(0);
  });

  test('signing out ends the session', async ({ page }) => {
    await signIn(page, newcomer);
    // Sign-out lives in the Settings sheet, behind the tab bar's last tab.
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Settings' })
      .click();
    // Exactly: "Sign out on all devices" sits below it.
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click();
    await page.waitForURL('**/en');
    await page.goto('/en/trips');
    await expect(page).toHaveURL(/\/en\/sign-in/);
  });

  test('pages send the security headers', async ({ request }) => {
    const res = await request.get('/en');
    const headers = res.headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).toMatch(
      /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
    );
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['x-content-type-options']).toBe('nosniff');
  });
});
