import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allFontFamilies, fontVariableName, themes } from '@trip-organizer/shared';
import { loadedFontFamilies } from './fontFamilies';

describe('theme fonts', () => {
  const families = allFontFamilies(Object.values(themes));

  it('loads every family a theme uses, Arabic pairs included', () => {
    expect([...loadedFontFamilies].sort()).toEqual(families);
  });

  it('exposes each family under the CSS variable the theme CSS expects', () => {
    const source = readFileSync(resolve(import.meta.dirname, 'fonts.ts'), 'utf8');
    for (const family of families) expect(source).toContain(`'${fontVariableName(family)}'`);
  });
});
