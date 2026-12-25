import { describe, expect, it } from 'vitest';
import ar from './ar.json';
import de from './de.json';
import en from './en.json';
import es from './es.json';
import fa from './fa.json';
import fi from './fi.json';
import fr from './fr.json';
import ru from './ru.json';
import sv from './sv.json';
import tr from './tr.json';

const catalogues = { en, sv, ar, fi, fa, fr, de, tr, es, ru };

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('messages', () => {
  it('has the same keys in every language', () => {
    for (const messages of Object.values(catalogues))
      expect(keys(messages).sort()).toEqual(keys(en).sort());
  });

  it('has a catalogue for every language the app ships, naming each in its own language', async () => {
    const { languages, productionLocales } = await import('@trip-organizer/shared');
    expect(Object.keys(catalogues).sort()).toEqual([...productionLocales].sort());
    for (const messages of Object.values(catalogues)) {
      for (const l of productionLocales) {
        expect((messages.language as Record<string, string>)[l]).toBe(languages[l].name);
      }
    }
  });

  it('names every EU-14 allergen in every language', async () => {
    const { eu14Allergens } = await import('@trip-organizer/shared');
    for (const messages of Object.values(catalogues)) {
      for (const code of eu14Allergens) expect(messages.allergens.codes[code], code).toBeTruthy();
    }
  });

  it('names and describes every step kind, look and transport mode in every language', async () => {
    const { stepArts, stepCategories, stepKinds, transportModes } =
      await import('@trip-organizer/shared');
    for (const messages of Object.values(catalogues)) {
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
