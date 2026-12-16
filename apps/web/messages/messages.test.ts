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

  it('names and describes every step kind, look and transport mode in every language', async () => {
    const { stepArts, stepCategories, stepKinds, transportModes } =
      await import('@trip-organizer/shared');
    for (const messages of [en, sv]) {
      const steps = messages.steps as unknown as {
        kinds: Record<string, { name?: string; description?: string; keywords?: string }>;
        looks: Record<string, string>;
        categories: Record<string, string>;
      };
      for (const kind of stepKinds) {
        const text = steps.kinds[kind.id];
        expect(text?.name, kind.id).toBeTruthy();
        expect(text?.description, kind.id).toBeTruthy();
        expect(text?.keywords, kind.id).toBeTruthy();
      }
      for (const art of stepArts) expect(steps.looks[art], art).toBeTruthy();
      for (const c of stepCategories) expect(steps.categories[c], c).toBeTruthy();
      const modes = messages.transportModes as Record<string, string>;
      for (const mode of transportModes) expect(modes[mode], mode).toBeTruthy();
    }
  });
});
