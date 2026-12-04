import { describe, expect, it } from 'vitest';
import en from './en.json';
import sv from './sv.json';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('messages', () => {
  it('has the same keys in English and Swedish', () => {
    expect(keys(sv).sort()).toEqual(keys(en).sort());
  });

  it('names every EU-14 allergen in every language', async () => {
    const { eu14Allergens } = await import('@trip-organizer/shared');
    for (const messages of [en, sv]) {
      for (const code of eu14Allergens) expect(messages.allergens.codes[code], code).toBeTruthy();
    }
  });
});
