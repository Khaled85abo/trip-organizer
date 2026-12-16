import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brandColorNames } from '@trip-organizer/shared';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { appIconGroups, appIconMotions, appIcons, isAppIconName } from './catalog';

const publicDir = resolve(import.meta.dirname, '../../public/app-icons');
const css = readFileSync(resolve(import.meta.dirname, '../../styles/app-icons.css'), 'utf8');

/** The visual direction guide's catalogue (design/travel_app_visual_direction_and_icon_design_guide.pdf). */
describe('icon library catalogue', () => {
  const fromGuide = appIcons.filter((i) => 'cell' in i);
  const added = appIcons.filter((i) => 'source' in i);

  it("covers the guide's vocabulary: 32 icons in its four groups", () => {
    const count = (group: string) => fromGuide.filter((i) => i.group === group).length;
    expect(appIconGroups.map(count)).toEqual([8, 8, 4, 12]);
  });

  it('adds the app’s own icons from design/icons, each from one file', () => {
    expect(added.map((i) => i.name)).toEqual(['old-trips']);
    expect(fromGuide.length + added.length).toBe(appIcons.length);
    for (const icon of added) {
      const source = 'source' in icon ? icon.source : '';
      expect(source).toMatch(/^design\/icons\/[a-z-]+\.png$/);
      expect(existsSync(resolve(import.meta.dirname, '../../../..', source)), source).toBe(true);
      expect(appIconGroups).toContain(icon.group);
    }
  });

  it('names every icon in lowercase kebab-case, once', () => {
    const names = appIcons.map((i) => i.name);
    for (const name of names) expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(new Set(names).size).toBe(names.length);
    expect(isAppIconName('restaurant')).toBe(true);
    expect(isAppIconName('restaurant-active')).toBe(false);
  });

  it("takes each icon from its own cell of the guide's 8 × 4 sheet", () => {
    const cells = fromGuide.map(({ cell: [row, column] }) => {
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThan(4);
      expect(column).toBeGreaterThanOrEqual(0);
      expect(column).toBeLessThan(8);
      return `${row}:${column}`;
    });
    expect(new Set(cells).size).toBe(32);
  });

  it('tints halos with brand colours only', () => {
    for (const icon of appIcons) expect(brandColorNames).toContain(icon.tint);
  });

  it('gives every icon a live motion, and every motion and cue its CSS', () => {
    for (const icon of appIcons) expect(appIconMotions).toContain(icon.idle);
    for (const motion of appIconMotions) expect(css).toContain(`[data-idle='${motion}']`);
    for (const cue of new Set(appIcons.flatMap((i) => ('cue' in i ? [i.cue] : []))))
      expect(css).toContain(`[data-cue='${cue}']`);
  });

  it('ships both sizes of every icon, with transparency, and nothing else', async () => {
    const expected = appIcons.flatMap((i) => [`${i.name}.webp`, `${i.name}-96.webp`]).sort();
    expect(readdirSync(publicDir).sort()).toEqual(expected);
    for (const icon of appIcons) {
      const large = await sharp(resolve(publicDir, `${icon.name}.webp`)).metadata();
      const small = await sharp(resolve(publicDir, `${icon.name}-96.webp`)).metadata();
      expect([large.width, large.height, large.hasAlpha], icon.name).toEqual([192, 192, true]);
      expect([small.width, small.height, small.hasAlpha], icon.name).toEqual([96, 96, true]);
    }
  });

  it('leaves the corners transparent: no white square around the medallion', async () => {
    for (const icon of appIcons) {
      const { data, info } = await sharp(resolve(publicDir, `${icon.name}.webp`))
        .raw()
        .toBuffer({ resolveWithObject: true });
      const alphaAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
      const last = info.width - 1;
      for (const [x, y] of [
        [0, 0],
        [last, 0],
        [0, last],
        [last, last],
      ] as const)
        expect(alphaAt(x, y), `${icon.name} ${x},${y}`).toBe(0);
      // The medallion's centre is solid.
      expect(alphaAt(info.width >> 1, info.height >> 1), icon.name).toBe(255);
    }
  });
});
