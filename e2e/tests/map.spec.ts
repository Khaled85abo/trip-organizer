import { expect, test, type Page } from '@playwright/test';

/**
 * The trip's map in the middle of a day, played from the guide's recording
 * (docs/plans/guide-live-screens.md): the afternoon of day 1, at its sixth
 * step. The card in view is always the step in focus.
 */
const open = async (page: Page, locale: string) => {
  await page.goto(`/${locale}/guide-screen/map/help-sharing`);
  await expect(page.locator('html')).toHaveAttribute('data-guide-screen', 'ready', {
    timeout: 40_000,
  });
  // Nothing in the guide's screens can be tapped: here it can.
  await page.evaluate(() =>
    document.querySelectorAll('[inert]').forEach((el) => el.removeAttribute('inert')),
  );
  return page.locator('ul.snap-x');
};

/** The number of the card nearest the middle, and of the one that is in focus. */
const cards = (page: Page) =>
  page.locator('ul.snap-x').evaluate((row) => {
    const middle = (el: Element) => {
      const box = el.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const all = [...row.children];
    const off = all.map((card) => Math.abs(middle(card) - middle(row)));
    return {
      inView: off.indexOf(Math.min(...off)) + 1,
      inFocus: all.findIndex((card) => card.querySelector('[aria-current]')) + 1,
    };
  });

test.describe('the map’s cards', () => {
  test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

  for (const locale of ['en', 'ar'])
    test(`follow the step in focus (${locale})`, async ({ page }) => {
      const row = await open(page, locale);
      const at = (n: number) => expect.poll(() => cards(page)).toEqual({ inView: n, inFocus: n });
      // Opened in the afternoon: at the step of the moment, not at the day's first.
      await at(6);

      const days = page.getByRole('tab');
      await days.nth(1).click();
      await at(1);
      await days.nth(0).click();
      await at(6);

      // Swiped: the focus follows the cards.
      await row.evaluate((el) => {
        const back = el.children[0]!.clientWidth;
        const rtl = getComputedStyle(el).direction === 'rtl';
        el.scrollBy({ left: rtl ? back : -back, behavior: 'smooth' });
      });
      await at(5);

      // Tapped on the map: the cards follow the focus.
      await page.locator('button[aria-pressed="false"]').first().dispatchEvent('click');
      await at(1);
    });
});
