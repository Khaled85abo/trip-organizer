import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';

/**
 * The trip without a connection (docs/plans/offline.md, steps 1–7): the
 * installed app opens on the trip happening now without signal, a kept tab
 * opens, a kept ticket's file opens in the app, everything else says it needs
 * a connection, the map keeps the streets looked at, and sign-out leaves nothing behind. The service worker runs only in production builds, so this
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

/** The kept files' paths (lib/offline/files.ts). */
const keptFiles = (page: Page) =>
  page.evaluate(async () =>
    (await (await caches.open('kept-files')).keys()).map((r) => new URL(r.url).pathname),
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

  // A ticket with a file for the whole trip: its file is kept too.
  const trip = `/en/trips/${tripId}`;
  await page.goto(`${trip}/documents`);
  await page.getByRole('button', { name: 'Add a document' }).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Name').fill('Train ticket');
  await form
    .locator('input[type=file]')
    .setInputFiles(resolve(import.meta.dirname, '../../apps/web/public/icons/icon-512.png'));
  await expect(form.getByText(/is ready to save/)).toBeVisible({ timeout: 20_000 });
  await form.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(form).toBeHidden();

  // The trip list fetches ahead; the worker keeps the trip's screens.
  await page.goto('/en/trips');
  await expect
    .poll(async () => (await kept(page)).screens, { timeout: 60_000 })
    .toEqual(expect.arrayContaining([trip, `${trip}/map`, `${trip}/todo`, '/en/trips']));
  // The data follows within a save or two (they run at most every 2 s).
  await expect
    .poll(async () => (await kept(page)).data)
    .toEqual(expect.arrayContaining(['trips/mine', `trip/${tripId}/timeline`]));
  await expect
    .poll(async () => (await keptFiles(page)).some((p) => p.startsWith('/__kept-file/Document/')))
    .toBe(true);
  // And the guide's topics for the way, whole (docs/plans/guide-live-screens.md, 4).
  await expect
    .poll(() => page.evaluate(async () => Boolean(await caches.match('/__kept/guide-en'))), {
      timeout: 30_000,
    })
    .toBe(true);

  // Without signal, at the start address: the trip happening now, from the phone.
  await context.setOffline(true);
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`${trip}$`));
  await expect(page.getByText('We meet at the harbour').first()).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toBeVisible();

  // A kept tab opens; a screen that is not kept says it needs a connection.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Map' }).click();
  await expect(page).toHaveURL(new RegExp(`${trip}/map$`));

  // The ticket: still there, and its file opens in the app, from the phone.
  await page.goto(`${trip}/documents`);
  const ticket = page.getByRole('listitem').filter({ hasText: 'Train ticket' });
  await expect(ticket.getByText('Available offline')).toBeVisible();
  await ticket.getByRole('button', { name: 'Open Train ticket' }).click();
  const picture = page.getByRole('dialog', { name: 'Train ticket' }).locator('img');
  await expect(picture).toHaveAttribute('src', /^\/__kept-file\/Document\//);
  await expect
    .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await page.keyboard.press('Escape');

  await page.goto(`${trip}/chat`);
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();

  // The guide, never opened before, with the app's own screens and their pictures.
  await page.goto('/en/guide/member/help');
  for (const screen of await page.locator('.guide-live').all()) {
    await screen.scrollIntoViewIfNeeded();
    await expect(screen).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
    const broken = await screen
      .locator('iframe')
      .evaluate((frame: HTMLIFrameElement) =>
        [...frame.contentDocument!.images]
          .filter((img) => img.complete && !img.naturalWidth)
          .map((img) => img.src),
      );
    expect(broken).toEqual([]);
  }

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
  await expect.poll(async () => keptFiles(page)).toEqual([]);
  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
});

/** The map's streets the worker keeps (offline plan, step 5): tiles, label fonts and the tile index. */
const keptTiles = (page: Page) =>
  page.evaluate(async () => (await (await caches.open('kept-tiles')).keys()).map((r) => r.url));

test('the map keeps the streets the member looked at, and forgets them at sign-out', async ({
  page,
  context,
}) => {
  // Real tiles from the map's host: this needs the internet while online.
  test.setTimeout(120_000);
  await signIn(page, { email: `offline-map-${Date.now()}@example.test` });
  const { tripId } = await call<{ tripId: string }>(page, 'createTrip', {
    title: { default: 'A day in Gothenburg' },
    startDate: stockholmDay(0),
    endDate: stockholmDay(1),
    timeZone: 'Europe/Stockholm',
    theme: { id: 'archipelago', mode: 'auto' },
    destination: { name: 'Gothenburg', geo: { lat: 57.7089, lng: 11.9746 } },
  });
  await call(page, 'inviteMembers', {
    tripId,
    emails: [`offline-map-guest-${Date.now()}@example.test`],
    role: 'member',
    locale: 'en',
  });
  await call(page, 'saveActivity', {
    tripId,
    type: 'gathering',
    title: { default: 'We meet at Lilla Bommen' },
    startAt: new Date(Date.now() + 2 * 3_600_000).toISOString(),
    location: { name: 'Lilla Bommen', geo: { lat: 57.7127, lng: 11.9665 } },
    config: {},
  });

  // The trip list tells the worker the trip is in its window; then the member looks at the map.
  // A brand-new account's trip can be missing from its list for a few seconds (Parse caches
  // the user's roles), so the list is loaded again until the worker keeps the trip's map.
  const trip = `/en/trips/${tripId}`;
  await expect
    .poll(
      async () => {
        await page.goto('/en/trips');
        await page.waitForTimeout(3_000);
        return (await kept(page)).screens;
      },
      { timeout: 60_000, intervals: [1_000] },
    )
    .toEqual(expect.arrayContaining([`${trip}/map`]));
  await page.goto(`${trip}/map`);
  const isTile = (url: string) => /\/\d{1,2}\/\d+\/\d+\.pbf$/.test(new URL(url).pathname);
  // Vector tiles are large: a phone's screen at street level needs only two or so. The tile
  // index and the label fonts come along, so the map draws without signal.
  await expect
    .poll(
      async () => {
        const urls = await keptTiles(page);
        return {
          tiles: urls.some(isTile),
          index: urls.some((url) => new URL(url).pathname === '/planet'),
          fonts: urls.some((url) => url.includes('/fonts/')),
        };
      },
      { timeout: 60_000 },
    )
    .toEqual({ tiles: true, index: true, fonts: true });
  const all = await keptTiles(page);
  const tiles = all.filter(isTile);
  // The trip's data is on the phone too (saves run at most every 2 s), so the map has its stops.
  await expect
    .poll(async () => (await kept(page)).data)
    .toEqual(expect.arrayContaining([`trip/${tripId}/timeline`]));

  // Without signal: the same streets come from the phone.
  await context.setOffline(true);
  await page.reload();
  const served = await page.evaluate(
    async (urls) =>
      Promise.all(
        urls.map(async (url) => {
          const res = await fetch(url).catch(() => null);
          return res?.ok ? (await res.arrayBuffer()).byteLength : 0;
        }),
      ),
    tiles.slice(0, 4),
  );
  expect(served.every((size) => size > 0)).toBe(true);
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();

  // Signed out: no street stays on the phone.
  await context.setOffline(false);
  await page.goto(trip);
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Settings' })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL('**/en');
  await expect.poll(async () => keptTiles(page)).toEqual([]);
});

test('an answer given without signal waits, survives a reload, and goes out once back', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await signIn(page, { email: `offline-outbox-${Date.now()}@example.test` });
  const { tripId } = await call<{ tripId: string }>(page, 'createTrip', {
    title: { default: 'An afternoon at sea' },
    startDate: stockholmDay(0),
    endDate: stockholmDay(1),
    timeZone: 'Europe/Stockholm',
    theme: { id: 'archipelago', mode: 'auto' },
  });
  await call(page, 'inviteMembers', {
    tripId,
    emails: [`offline-outbox-guest-${Date.now()}@example.test`],
    role: 'member',
    locale: 'en',
  });
  const { activityId } = await call<{ activityId: string }>(page, 'saveActivity', {
    tripId,
    type: 'custom',
    title: { default: 'Boat to Vinga' },
    startAt: new Date(Date.now() + 3 * 3_600_000).toISOString(),
    config: {},
  });
  await call(page, 'saveAction', {
    tripId,
    activityId,
    kind: 'rsvp',
    title: { default: 'Coming on the boat?' },
  });

  // The step's page and the trip's data are kept (a brand-new account's list can lag: reload).
  const trip = `/en/trips/${tripId}`;
  const step = `${trip}/activity/${activityId}`;
  await expect
    .poll(
      async () => {
        await page.goto('/en/trips');
        await page.waitForTimeout(3_000);
        return (await kept(page)).screens;
      },
      { timeout: 60_000, intervals: [1_000] },
    )
    .toEqual(expect.arrayContaining([step]));
  await page.goto(step);
  await expect
    .poll(async () => (await kept(page)).data)
    .toEqual(expect.arrayContaining([`trip/${tripId}/timeline`]));
  const rsvp = page.getByRole('region', { name: 'Coming on the boat?' });

  // Without signal: the answer waits, and the notice counts it.
  await context.setOffline(true);
  await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toBeVisible();
  await rsvp.getByRole('button', { name: 'Yes' }).click();
  await expect(rsvp.getByText('Waiting to send')).toBeVisible();
  await expect(page.getByText('1 change waits to be sent.')).toBeVisible();

  // Closed and opened again without signal (the copy is saved at most every 2 s): still waiting.
  await page.waitForTimeout(3_000);
  await page.reload();
  await expect(rsvp.getByText('Waiting to send')).toBeVisible();

  // Back online: it goes out, and the answer is the server's.
  await context.setOffline(false);
  await expect(rsvp.getByText('Waiting to send')).toBeHidden({ timeout: 30_000 });
  await expect(rsvp.getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(rsvp.getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
});

test('Settings says what the phone keeps, and Clear gives it up until it is needed again', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await signIn(page, { email: `offline-storage-${Date.now()}@example.test` });
  const { tripId } = await call<{ tripId: string }>(page, 'createTrip', {
    title: { default: 'A weekend by the sea' },
    startDate: stockholmDay(0),
    endDate: stockholmDay(1),
    timeZone: 'Europe/Stockholm',
    theme: { id: 'archipelago', mode: 'auto' },
    destination: { name: 'Gothenburg', geo: { lat: 57.7089, lng: 11.9746 } },
  });
  await call(page, 'inviteMembers', {
    tripId,
    emails: [`offline-storage-guest-${Date.now()}@example.test`],
    role: 'member',
    locale: 'en',
  });
  const trip = `/en/trips/${tripId}`;
  await expect
    .poll(
      async () => {
        await page.goto('/en/trips');
        await page.waitForTimeout(3_000);
        return (await kept(page)).screens;
      },
      { timeout: 60_000, intervals: [1_000] },
    )
    .toEqual(expect.arrayContaining([`${trip}/map`]));
  await page.goto(`${trip}/map`);
  await expect
    .poll(async () => (await keptTiles(page)).length, { timeout: 60_000 })
    .toBeGreaterThan(0);

  // The Settings sheet: how much, for which trip, within the budget.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Settings' })
    .click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText(/MB for A weekend by the sea/)).toBeVisible();
  await expect(sheet.getByText(/within 50 MB/)).toBeVisible();

  // Clear: the streets go, and what the trip needs now comes back while online.
  await sheet.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(sheet.getByText(/^Cleared\./)).toBeVisible();
  await expect.poll(async () => keptTiles(page)).toEqual([]);
  await expect
    .poll(async () => (await kept(page)).screens, { timeout: 60_000 })
    .toEqual(expect.arrayContaining([trip, `${trip}/map`]));
});
