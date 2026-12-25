import { expect, test, type Page } from '@playwright/test';
import {
  enterSignInCode,
  expectAccessible,
  invitationLink,
  mailboxMark,
  organizer,
  signIn,
} from './helpers';

/**
 * The Phase 2 golden path (docs/06-architecture.md#testing): an organizer
 * creates a trip and invites a member; the member accepts, fills in their
 * profile and picks a lunch dish; the restaurant opens its link and sees the
 * right count and the allergy flag, without the member's name.
 */
const member = { email: 'member11@example.test', name: 'Omar Farouk' };

const isoDay = (offset: number) => {
  const d = new Date(Date.now() + offset * 24 * 3600_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Stockholm' }).format(d);
};

/** Join sends a code to the invited address; the code (and a name, the first time) joins the trip. */
async function signInFromInvitation(page: Page, link: string) {
  await page.goto(link);
  const mark = await mailboxMark(page, member.email);
  await page.getByRole('button', { name: 'Join the trip', exact: true }).click();
  // The page knows the invited address only masked: the member types it.
  await page.getByLabel('Your email').fill(member.email);
  await page.getByRole('button', { name: 'Send me a code' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await enterSignInCode(page, member.email, mark, member.name);
}

test('an organizer plans a lunch, a member chooses, and the restaurant sees it', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const title = `Golden path ${Date.now()}`;
  const day = isoDay(30);

  // --- Organizer: create the trip and invite the member ---------------------
  const organizerContext = await browser.newContext();
  const page = await organizerContext.newPage();
  await signIn(page, organizer);
  await page.getByRole('link', { name: 'Plan a trip' }).click();
  await page.getByLabel('Trip name').fill(title);
  await page.getByLabel('First day').fill(day);
  await page.getByLabel('Last day').fill(day);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('radio', { name: /Archipelago/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByLabel('Email addresses').fill(member.email);
  await expect(page.getByText('1 invitation')).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Create trip', exact: true }).click();
  await page.waitForURL(/\/en\/trips\/[A-Za-z0-9]+\/plan$/);
  const tripUrl = page.url().replace(/\/plan$/, '');

  // --- Organizer: a lunch with a menu and a deadline ------------------------
  // A new trip opens the step gallery on its first day.
  await page
    .getByRole('dialog', { name: 'Add a step' })
    .getByRole('button', { name: /^Lunch/ })
    .click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Title').fill('Lunch at the harbour');
  await editor.getByRole('button', { name: 'Add a course', exact: true }).click();
  await editor.getByLabel('Course', { exact: true }).fill('Main course');
  await editor.getByRole('button', { name: 'Add a dish', exact: true }).click();
  await editor.getByLabel('Dish', { exact: true }).fill('Baked cod');
  await editor.getByRole('button', { name: 'Fish', exact: true }).click();
  await editor.getByRole('button', { name: 'Add a dish', exact: true }).click();
  await editor.getByLabel('Dish', { exact: true }).nth(1).fill('Walnut salad');
  await editor.getByRole('button', { name: 'Tree nuts', exact: true }).nth(1).click();
  // When choices close: a time of our own instead of a preset.
  await editor.getByText('Pick a time', { exact: true }).click();
  await editor.getByLabel('Closes on').fill(isoDay(20));
  await editor.getByLabel('At', { exact: true }).fill('18:00');
  await expect(editor.getByText(/Members can choose and change until/)).toBeVisible();
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(editor).toBeHidden();
  // The path planner glides to the new step: its card shows it.
  await expect(page.getByRole('heading', { name: 'Lunch at the harbour' })).toBeVisible();

  // --- Organizer: the restaurant's link -------------------------------------
  // Organizer tools live in the Settings sheet.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('button', { name: 'Settings' })
    .click();
  await page.getByRole('dialog').getByRole('link', { name: 'Partners' }).click();
  await page.getByRole('button', { name: 'Add a partner', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Sjökrogen');
  await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'New link', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Lunch at the harbour' })).toBeChecked();
  await page.getByRole('button', { name: 'Create link', exact: true }).click();
  const partnerUrl = await page.getByLabel('Partner link').inputValue();
  expect(partnerUrl).toMatch(/\/sv\/p\/[A-Za-z0-9_-]{43}$/);
  await organizerContext.close();

  // --- Member: accept, profile, consent, choose -----------------------------
  const memberContext = await browser.newContext();
  const memberPage = await memberContext.newPage();
  await signInFromInvitation(memberPage, await invitationLink(memberPage, member.email, title));
  await memberPage.waitForURL(/\/trips\/[A-Za-z0-9]+\/welcome/);
  await memberPage.getByRole('link', { name: /Fill in your profile|Review your profile/ }).click();
  // Tick the allergen, then say how serious it is (design/'s Dietary Preferences rows).
  await memberPage.getByRole('checkbox', { name: 'Tree nuts', exact: true }).check();
  await memberPage
    .getByRole('group', { name: 'How serious is your Tree nuts allergy?' })
    .getByRole('radio', { name: /^Severe allergy/ })
    .check();
  // The member may have a profile from an earlier run: switch the pen on, never off.
  const pen = memberPage.getByRole('switch', { name: 'I carry an adrenaline pen' });
  if ((await pen.getAttribute('aria-checked')) !== 'true') await pen.click();
  await expect(pen).toHaveAttribute('aria-checked', 'true');
  await memberPage.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await memberPage.waitForURL(/\/welcome$/);
  await memberPage.getByRole('button', { name: 'Continue to the trip', exact: true }).click();
  await memberPage.waitForURL(tripUrl);

  // The lunch is the next point: its focus card asks for a dish, and the sheet
  // shows the menu, safest dish first.
  await memberPage.getByRole('button', { name: 'Choose your meal', exact: true }).click();
  const sheet = memberPage.getByRole('dialog', { name: 'Lunch at the harbour' });
  await expect(sheet.getByText('Contains Tree nuts. You listed: Severe allergy.')).toBeVisible();
  const dishes = memberPage.getByRole('radio', { name: /Baked cod|Walnut salad/ });
  await expect(dishes.first()).toHaveAccessibleName('Baked cod');
  await memberPage.getByRole('radio', { name: 'Baked cod' }).check();
  await memberPage.getByRole('button', { name: 'Confirm choice', exact: true }).click();
  await expect(sheet.getByText('Your choice is saved!')).toBeVisible();
  await expectAccessible(memberPage);
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  // The focus card now shows the choice.
  await expect(memberPage.getByRole('article').getByText('Baked cod')).toBeVisible();
  await memberContext.close();

  // --- Restaurant: no account, the right numbers, no names ------------------
  const partnerContext = await browser.newContext();
  const partnerPage = await partnerContext.newPage();
  await partnerPage.goto(partnerUrl.replace('/sv/p/', '/en/p/'));
  await expect(partnerPage.getByRole('heading', { name: 'Lunch at the harbour' })).toBeVisible();
  const lunch = partnerPage.getByRole('article');
  await expect(lunch.getByText('guests', { exact: true })).toBeVisible();
  await expect(lunch.getByText('2', { exact: true })).toBeVisible();
  await expect(
    lunch.getByRole('listitem').filter({ hasText: '×' }).filter({ hasText: 'Baked cod' }),
  ).toContainText('× 1');
  await expect(lunch.getByText('Tree nuts: Severe allergy')).toBeVisible();
  await expect(lunch.getByText('Carries an adrenaline pen')).toBeVisible();
  await expect(partnerPage.getByText(member.name)).toHaveCount(0);
  await expectAccessible(partnerPage);
  await partnerContext.close();
});
