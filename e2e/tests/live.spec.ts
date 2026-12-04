import { expect, test } from '@playwright/test';
import { expectAccessible, signIn } from './helpers';

/**
 * LiveQuery end to end: a trip created while the list is open appears without
 * a reload, and opens in its own theme. Uses member12, so the organizer's
 * list stays empty for the foundations tests.
 */
test('a new trip appears live and opens in its own theme', async ({ page }) => {
  // Wait until the LiveQuery server acknowledges the trip-list subscription,
  // so the trip is created after the browser is listening (cold dev servers are slow).
  const subscribed = new Promise<void>((resolve) => {
    page.on('websocket', (ws) => {
      if (!ws.url().startsWith('ws://localhost:1337')) return;
      ws.on('framereceived', (frame) => {
        if (String(frame.payload).includes('"op":"subscribed"')) resolve();
      });
    });
  });
  await signIn(page, { email: 'member12@example.test', password: 'member' });
  await subscribed;
  const session = (await (await page.request.get('/api/auth/session')).json()) as {
    parseSessionToken: string;
  };
  expect(session.parseSessionToken).toMatch(/^r:/);

  const title = `Northern lights ${Date.now()}`;
  const created = await page.request.post('http://localhost:1337/parse/functions/createTrip', {
    headers: {
      'X-Parse-Application-Id': 'trip-organizer',
      'X-Parse-Session-Token': session.parseSessionToken,
    },
    data: {
      title: { default: title },
      startDate: '2027-01-15',
      endDate: '2027-01-17',
      timeZone: 'Europe/Stockholm',
      theme: { id: 'winter-aurora', mode: 'auto' },
      emoji: '🌌',
    },
  });
  expect(created.ok()).toBe(true);

  // No reload: the new membership arrives over LiveQuery.
  const card = page.getByRole('link', { name: `Open ${title}` });
  await expect(card).toBeVisible({ timeout: 10_000 });

  await card.click();
  await expect(page.getByRole('heading', { level: 1, name: new RegExp(title) })).toBeVisible();
  await expect(page.locator('[data-theme="winter-aurora"]').first()).toBeVisible();
  await expectAccessible(page);
});
