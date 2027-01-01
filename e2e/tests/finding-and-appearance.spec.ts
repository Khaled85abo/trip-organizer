import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, signIn } from './helpers';

/**
 * The review of 2026-12-16: Home for upcoming and current trips and Old
 * trips in the bottom bar, search and filters on both lists, the day tabs just above the tab bar, the colour
 * mode in plain view in Settings, a day that stays a day in dark mode, and
 * the travel profile's drinks question. Each test signs in a new account, so
 * its trip list holds only what it creates.
 */

const PARSE = 'http://localhost:1337/parse';

async function parseHeaders(page: Page) {
  const session = (await (await page.request.get('/api/auth/session')).json()) as {
    parseSessionToken: string;
  };
  return {
    'X-Parse-Application-Id': 'trip-organizer',
    'X-Parse-Session-Token': session.parseSessionToken,
  };
}

async function call<T>(page: Page, fn: string, data: unknown): Promise<T> {
  const res = await page.request.post(`${PARSE}/functions/${fn}`, {
    headers: await parseHeaders(page),
    data,
  });
  expect(res.ok(), await res.text()).toBe(true);
  return ((await res.json()) as { result: T }).result;
}

async function createTrip(
  page: Page,
  title: string,
  startDate: string,
  endDate: string,
  destination?: string,
): Promise<string> {
  const { tripId } = await call<{ tripId: string }>(page, 'createTrip', {
    title: { default: title },
    startDate,
    endDate,
    timeZone: 'Europe/Stockholm',
    theme: { id: 'archipelago', mode: 'auto' },
    ...(destination ? { destination: { name: destination } } : {}),
  });
  return tripId;
}

const newAccount = (what: string) => ({ email: `${what}-${Date.now()}@example.test` });

test('Home lists upcoming trips, Old trips in the bottom bar the rest, with search', async ({
  page,
}) => {
  await signIn(page, newAccount('finder'));
  await createTrip(page, 'Kick-off on Sandhamn', '2027-06-11', '2027-06-12', 'Sandhamn');
  await createTrip(page, 'Board retreat', '2027-03-04', '2027-03-05', 'Åre');
  await createTrip(page, 'Christmas lunch', '2027-12-17', '2027-12-17', 'Stockholm');
  await createTrip(page, 'Spring fair', '2027-04-02', '2027-04-02', 'Uppsala');
  await createTrip(page, 'Northern lights', '2026-02-01', '2026-02-04', 'Tromsø');
  await createTrip(page, 'Summer party', '2026-08-20', '2026-08-21', 'Vaxholm');
  await createTrip(page, 'Autumn walk', '2025-10-01', '2025-10-02', 'Tyresta');
  await createTrip(page, 'Kayak weekend', '2026-05-09', '2026-05-10', 'Utö');
  await page.goto('/en/trips');

  // Home: upcoming and current trips only.
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: /^Open / })).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Open Northern lights' })).toBeHidden();

  // A place, typed without its ø, finds the old trip from Home and takes the search along.
  await page.getByRole('searchbox', { name: 'Search your trips' }).fill('tromso');
  await expect(page.getByRole('heading', { name: 'No trips match' })).toBeVisible();
  await page.getByRole('link', { name: 'Show 1 old trip' }).click();
  await expect(page).toHaveURL(/\/en\/trips\/past\?q=tromso$/);
  await expect(page.getByRole('searchbox', { name: 'Search your trips' })).toHaveValue('tromso');
  await expect(page.getByRole('link', { name: /^Open / })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Open Northern lights' })).toBeVisible();

  // Old trips from the bottom bar: the trips that are over, narrowed by year.
  await bar.getByRole('link', { name: 'Old trips' }).click();
  await expect(page).toHaveURL(/\/en\/trips\/past$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Old trips' })).toBeVisible();
  await expect(bar.getByRole('link', { name: 'Old trips' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('link', { name: /^Open / })).toHaveCount(4);
  await page.getByRole('group', { name: 'Year' }).getByRole('button', { name: '2025' }).click();
  await expect(page.getByRole('link', { name: /^Open / })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Open Autumn walk' })).toBeVisible();
  await expectAccessible(page);

  // Home leads back to the upcoming trips.
  await bar.getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/en\/trips$/);
  await expect(page.getByRole('link', { name: /^Open / })).toHaveCount(4);
});

test('My Trip: the day tabs sit above the tab bar, and a day stays bright in dark mode', async ({
  page,
}) => {
  await signIn(page, newAccount('days'));
  const tripId = await createTrip(page, 'Two days on Sandhamn', '2027-06-11', '2027-06-12');
  const step = (title: string, startAt: string) =>
    call(page, 'saveActivity', {
      tripId,
      type: 'gathering',
      title: { default: title },
      startAt,
      config: {},
    });
  await step('We meet at Strömkajen', '2027-06-11T06:30:00.000Z');
  await step('Breakfast together', '2027-06-12T06:00:00.000Z');
  await page.goto(`/en/trips/${tripId}`);

  const days = page.getByRole('navigation', { name: 'Days of the trip' });
  const tabBar = page.getByRole('navigation', { name: 'Main' });
  // The server may not know a trip just made for five seconds; the app asks again until it does.
  await expect(days).toBeVisible({ timeout: 15_000 });
  const viewport = page.viewportSize()!;
  const daysBox = (await days.boundingBox())!;
  const barBox = (await tabBar.locator('ul').boundingBox())!;
  // Just above the tab bar, within the thumb's reach; nothing over the top of the scene.
  expect(daysBox.y + daysBox.height).toBeLessThanOrEqual(barBox.y + 1);
  expect(barBox.y - (daysBox.y + daysBox.height)).toBeLessThan(20);
  expect(daysBox.y).toBeGreaterThan(viewport.height * 0.75);
  expect(daysBox.height).toBeLessThanOrEqual(48);

  const tabs = days.getByRole('button');
  await expect(tabs.first()).toHaveAttribute('aria-current', 'date');
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'date');
  // "Jump to now" floats beside the tabs without moving them.
  const jump = page.getByRole('button', { name: 'Jump to now' });
  await expect(jump).toBeVisible();
  const jumpBox = (await jump.boundingBox())!;
  expect(Math.abs(jumpBox.y + jumpBox.height / 2 - (daysBox.y + daysBox.height / 2))).toBeLessThan(
    4,
  );
  expect(Math.abs((await days.boundingBox())!.x - daysBox.x)).toBeLessThan(1);
  await jump.click();
  await expect(tabs.first()).toHaveAttribute('aria-current', 'date');
  await expectAccessible(page);

  // Dark mode: a sunny day keeps its daylight haze, and the badge its dark ink on white.
  await page
    .context()
    .addCookies([{ name: 'to_mode', value: 'dark', url: 'http://localhost:3000' }]);
  await page.goto(`/en/trips/${tripId}?weather=clear&light=day`);
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  const layer = page.locator('.weather-layer[data-light="day"]').last();
  await expect(layer).toBeAttached();
  expect(
    await layer.evaluate((el) => getComputedStyle(el).getPropertyValue('--ws-haze').trim()),
  ).toBe('#f4efec');
  const badge = page.locator('button.weather-badge');
  await expect(badge).toBeVisible();
  expect(await badge.evaluate((el) => getComputedStyle(el).color)).toBe('rgb(26, 35, 80)');
});

test('Settings shows the colour mode, and the travel profile asks about drinks', async ({
  page,
}) => {
  await signIn(page, newAccount('look'));

  // In plain view as soon as Settings opens: no row to unfold first.
  await page.getByRole('button', { name: 'Settings' }).click();
  const sheet = page.getByRole('dialog', { name: 'Settings' });
  const mode = sheet.getByRole('radiogroup', { name: 'Colour mode' });
  await expect(mode).toBeVisible();
  await expect(sheet.getByRole('combobox', { name: 'Language' })).toBeVisible();
  await mode.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await expect(sheet.getByRole('switch', { name: 'Reduce motion' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expectAccessible(page);

  // Kept for the next visit, and back to light in one tap.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  await page.getByRole('button', { name: 'Settings' }).click();
  await sheet.getByRole('radio', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'light');
  await page.keyboard.press('Escape');

  await page.goto('/en/profile');
  const drinks = page.getByRole('group', { name: 'Drinks at meals and events' });
  await expect(drinks).toBeVisible();
  await expect(drinks).toHaveAccessibleDescription(/serve you the right ones/);
  await expect(drinks.getByRole('radio')).toHaveCount(3);
  await drinks.getByRole('radio', { name: 'Without alcohol' }).check();
  await expect(drinks.getByRole('radio', { name: 'Without alcohol' })).toBeChecked();
  await expect(drinks.getByRole('radio', { name: 'With alcohol' })).not.toBeChecked();
  await expect(drinks.getByRole('radio', { name: 'Either is fine' })).not.toBeChecked();
});
