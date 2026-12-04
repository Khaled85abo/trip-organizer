import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface IndexEntry {
  id: string;
  title: string;
  name: string;
  type: 'story' | 'docs';
}

const index = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../apps/web/storybook-static/index.json'), 'utf8'),
) as { entries: Record<string, IndexEntry> };
const stories = Object.values(index.entries).filter((e) => e.type === 'story');

const themes = ['home', 'archipelago', 'winter-aurora'] as const;
const modes = ['light', 'dark'] as const;
const directions = ['ltr', 'rtl'] as const;

for (const story of stories) {
  test.describe(`${story.title} / ${story.name}`, () => {
    for (const theme of themes) {
      for (const mode of modes) {
        for (const direction of directions) {
          const variant = `${theme}-${mode}-${direction}`;
          test(variant, async ({ page }) => {
            const globals = `theme:${theme};mode:${mode};direction:${direction};motion:reduce`;
            await page.goto(`/iframe.html?id=${story.id}&viewMode=story&globals=${globals}`);
            await page.locator('#storybook-root').waitFor();
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator('html')).toHaveAttribute('dir', direction);
            await expect(page).toHaveScreenshot(`${story.id}--${variant}.png`, { fullPage: true });

            // Accessibility once per theme and mode: direction does not change contrast or roles.
            if (direction === 'ltr') {
              const results = await new AxeBuilder({ page })
                .include('#storybook-root')
                .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
                .analyze();
              const blocking = results.violations.filter(
                (v) => v.impact === 'serious' || v.impact === 'critical',
              );
              expect(
                blocking.map(
                  (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
                ),
              ).toEqual([]);
            }
          });
        }
      }
    }
  });
}
