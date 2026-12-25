import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';

/**
 * The trip without a connection (docs/plans/offline.md, steps 1–3): the
 * installed app opens on the trip happening now without signal, a kept tab
 * opens, everything else says it needs a connection, and sign-out leaves
 * nothing behind. The service worker runs only in production builds, so this
 * needs one: `npm run build -w @trip-organizer/web`, then
 * `AUTH_SECRET=… npm run start -w @trip-organizer/web`, then
 * `E2E_PRODUCTION=1 npx playwright test -c e2e/playwright.config.ts offline`.
 */
test.skip(
  !process.env.E2E_PRODUCTION,
  'needs a production build: the service worker runs only there',
);

const PARSE = 'http://localhost:1337/parse';

async function call<T>(page: Page, fn: string, data: unknown): Promise<T> {
  const session = (await (await page.request.get('/api/auth/session')).json()) as {
    parseSessionToken: string;
  };
  const res = await page.request.post(`${PARSE}/functions/${fn}`, {
    headers: {
      'X-Parse-Application-Id': 'trip-organizer',
      'X-Parse-Session-Token': session.parseSessionToken,
    },
    data,
  });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { result: T }).result;
}

const stockholmDay = (offsetDays: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm' }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );

/** The paths of the screens the worker keeps, and the queries in the kept data. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const screens = (await (await caches.open('kept-screens')).keys()).map(
      (r) => new URL(r.url).pathname,
    );
    const data = await new Promise<string[]>((resolve) => {
      const open = indexedDB.open('trip-organizer-offline');
      open.onupgradeneeded = () => open.result.createObjectStore('kept');
      open.onsuccess = () => {
        const all = open.result.transaction('kept', 'readonly').objectStore('kept').getAll();
        all.onsuccess = () =>
          resolve(
            (all.result as string[]).flatMap((json) =>
              (
                JSON.parse(json) as { clientState: { queries: { queryKey: unknown[] }[] } }
              ).clientState.queries.map((q) => q.queryKey.join('/')),
            ),
          );
      };
    });
    return { screens, data };
  });

test('the installed app opens on the trip without signal, and forgets it at sign-out', async ({
  page,
  context,
}) => {
  // The worker fetches the trip's screens and their files ahead: slow on a fresh browser.
  test.setTimeout(120_000);
  await signIn(page, { email: `offline-${Date.now()}@example.test` });
  const { tripId } = await call<{ tripId: string }>(page, 'createTrip', {
    title: { default: 'Three days in Gothenburg' },
    startDate: stockholmDay(0),
    endDate: stockholmDay(2),
    timeZone: 'Europe/Stockholm',
    theme: { id: 'archipelago', mode: 'auto' },
  });
  // Drafts are never kept (members cannot see them): an invitation makes the trip real.
  await call(page, 'inviteMembers', {
    tripId,
    emails: [`offline-guest-${Date.now()}@example.test`],
    role: 'member',
    locale: 'en',
  });
  await call(page, 'saveActivity', {
    tripId,
    type: 'gathering',
    title: { default: 'We meet at the harbour' },
    startAt: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    config: {},
  });

  // The trip list fetches ahead; the worker keeps the trip's screens.
  await page.goto('/en/trips');
  const trip = `/en/trips/${tripId}`;
  await expect
    .poll(async () => (await kept(page)).screens, { timeout: 60_000 })
    .toEqual(expect.arrayContaining([trip, `${trip}/map`, `${trip}/todo`, '/en/trips']));
  // The data follows within a save or two (they run at most every 2 s).
  await expect
    .poll(async () => (await kept(page)).data)
    .toEqual(expect.arrayContaining(['trips/mine', `trip/${tripId}/timeline`]));

  // Without signal, at the start address: the trip happening now, from the phone.
  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`${trip}$`));
  await expect(page.getByText('We meet at the harbour').first()).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toBeVisible();

  // A kept tab opens; a screen that is not kept says it needs a connection.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' }).click();
  await expect(page).toHaveURL(new RegExp(`${trip}/map$`));
  await page.goto(`${trip}/chat`);
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();

  // Back online, signed out: nothing of the trip stays on the phone.
  await context.setOffline(false);
  await page.goto(trip);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Settings' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL('**/en');
  await expect.poll(async () => kept(page)).toEqual({ screens: [], data: [] });
  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
});
