import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eu14Allergens, productionLocales } from '@trip-organizer/shared';
import { buildCard } from './card';
import { cardPhrases } from './phrases';

const catalogue = (lang: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../messages', `${lang}.json`), 'utf8')) as {
    allergens: { codes: Record<string, string> };
  };

describe('allergy card words', () => {
  it('has every language, and uses the catalogues’ allergen names', () => {
    expect(Object.keys(cardPhrases).sort()).toEqual([...productionLocales].sort());
    for (const lang of productionLocales) {
      const names = catalogue(lang).allergens.codes;
      for (const code of eu14Allergens) expect(cardPhrases[lang].allergens[code]).toBe(names[code]);
      for (const value of Object.values(cardPhrases[lang]))
        if (typeof value === 'string') expect(value.trim().length, lang).toBeGreaterThan(0);
    }
  });
});

describe('buildCard', () => {
  it('puts the dangerous first and says the pen', () => {
    const card = buildCard(
      {
        dietType: 'halal',
        allergies: [
          { code: 'milk', severity: 'allergy' },
          { code: 'peanuts', severity: 'severe', adrenalinePen: true },
        ],
        intolerances: [{ label: 'Kiwi', severity: 'intolerance' }],
      },
      'ar',
    )!;
    expect(card.title).toBe('حساسية من الطعام');
    expect(card.entries.map((e) => e.name)).toEqual(['الفول السوداني', 'الحليب', 'Kiwi']);
    expect(card.entries[0]).toMatchObject({ severe: true, line: cardPhrases.ar.severe });
    expect(card.pen).toBe(cardPhrases.ar.pen);
    expect(card.diet).toBe(cardPhrases.ar.diets.halal);
  });

  it('is a diet card without allergies, and nothing without needs', () => {
    const diet = buildCard({ dietType: 'vegan', allergies: [], intolerances: [] }, 'sv')!;
    expect(diet.title).toBe('Specialkost');
    expect(diet.entries).toEqual([]);
    expect(diet.pen).toBeNull();
    expect(buildCard({ dietType: 'none', allergies: [], intolerances: [] }, 'en')).toBeNull();
    expect(
      buildCard(
        { dietType: 'other', dietNote: ' No mushrooms ', allergies: [], intolerances: [] },
        'en',
      )?.note,
    ).toBe('No mushrooms');
    expect(buildCard(null, 'en')).toBeNull();
  });
});
