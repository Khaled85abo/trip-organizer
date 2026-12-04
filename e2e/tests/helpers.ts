import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const organizer = { email: 'organizer@example.test', password: 'organizer' };
/** A test user nothing else adds to trips, so their list stays empty (Phase 1 definition of done). */
export const newcomer = { email: 'member10@example.test', password: 'member' };

/** Signs in through the real Keycloak login page, as a member would. */
export async function signIn(page: Page, user = organizer) {
  await page.goto('/en');
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Keycloak may skip the form when an SSO session already exists.
  await page.waitForURL(/\/realms\/trip-organizer\/|\/en\/trips/);
  if (page.url().includes('/realms/trip-organizer/')) {
    await page.locator('#username').fill(user.email);
    await page.locator('#password').fill(user.password);
    await page.locator('#kc-login').click();
  }
  await page.waitForURL('**/en/trips');
}

/** The token in the latest invitation email to an address, from Mailpit's API. */
export async function invitationLink(
  page: Page,
  email: string,
  tripTitle: string,
): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const search = (await (
      await page.request.get(
        `http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=20`,
      )
    ).json()) as { messages?: { ID: string; Subject: string }[] };
    const message = search.messages?.find((m) => m.Subject.includes(tripTitle));
    if (message) {
      const full = (await (
        await page.request.get(`http://localhost:8025/api/v1/message/${message.ID}`)
      ).json()) as { Text: string };
      const link = full.Text.match(
        /http:\/\/localhost:3000\/[a-z-]+\/invite\/[A-Za-z0-9_-]{43}/,
      )?.[0];
      if (link) return link;
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`No invitation email to ${email} for ${tripTitle}`);
}

/** No serious or critical accessibility violations (docs/09-roadmap.md quality gates). */
export async function expectAccessible(page: Page) {
  // Let entrance animations (a sheet fading in) settle: mid-fade text reads as low contrast.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

export async function setCookie(page: Page, name: string, value: string) {
  await page.context().addCookies([{ name, value, url: 'http://localhost:3000' }]);
}
