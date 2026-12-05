import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const organizer = { email: 'organizer@example.test' };
/** A test user nothing else adds to trips, so their list stays empty (Phase 1 definition of done). */
export const newcomer = { email: 'member10@example.test' };

async function newestMessage(page: Page, email: string) {
  const search = (await (
    await page.request.get(
      `http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`,
    )
  ).json()) as { messages?: { ID: string; Subject: string }[] };
  return search.messages?.[0] ?? null;
}

/** The newest email to an address, before a code is asked for: the code's email is the next one. */
export async function mailboxMark(page: Page, email: string): Promise<string | null> {
  return (await newestMessage(page, email))?.ID ?? null;
}

/** The sign-in code in the first email to an address after `mark`, from Mailpit's API. */
export async function signInCode(page: Page, email: string, mark: string | null): Promise<string> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const message = await newestMessage(page, email);
    const code = message && message.ID !== mark ? message.Subject.match(/\b(\d{6})\b/)?.[1] : null;
    if (code) return code;
    await page.waitForTimeout(250);
  }
  throw new Error(`No sign-in code email to ${email}`);
}

/**
 * Types the code from the email into the code step, and a name if the
 * account is new. The code step must be on screen; `mark` is from `mailboxMark`.
 */
export async function enterSignInCode(
  page: Page,
  email: string,
  mark: string | null,
  name = 'Test',
) {
  const codeField = page.getByLabel('Code from the email');
  await codeField.fill(await signInCode(page, email, mark));
  // The code step gives way to the name step (a new account) or to the next page.
  await expect(codeField).toBeHidden({ timeout: 20_000 });
  const nameField = page.getByLabel('Your name');
  if (await nameField.isVisible().catch(() => false)) {
    await nameField.fill(name);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  }
}

/** Signs in with a code sent by email, as a member would. */
export async function signIn(page: Page, user: { email: string } = organizer) {
  await page.goto('/en');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Your email').fill(user.email);
  const mark = await mailboxMark(page, user.email);
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await enterSignInCode(page, user.email, mark);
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
