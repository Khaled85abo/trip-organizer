import { describe, expect, it } from 'vitest';
import { languages } from '../i18n/locales';
import { countries } from './countries';
import { phraseKeys, phrases, phraseSounds } from './phrases';
import { currencyOf, customsNotes, practicalFor } from './practical';

describe('good to know about a country', () => {
  it('has the money of every country the app knows', () => {
    for (const country of Object.keys(countries)) {
      expect(currencyOf(country), country).toMatch(/^[A-Z]{3}$/);
      expect(
        () => new Intl.NumberFormat('en', { style: 'currency', currency: currencyOf(country)! }),
      ).not.toThrow();
    }
    expect(currencyOf('SY')).toBe('SYP');
    expect(currencyOf('BG')).toBe('EUR');
    expect(currencyOf(null)).toBeNull();
  });

  it('gives each country one note on paying and one on tipping', () => {
    for (const country of Object.keys(countries)) {
      const { notes } = practicalFor(country, false)!;
      const count = (prefix: RegExp) => notes.filter((n) => prefix.test(n)).length;
      expect(count(/^(mostlyCard|cardAndCash|carryCash|foreignCards)$/), country).toBe(1);
      expect(count(/^tip/), country).toBe(1);
      expect(notes).toEqual(customsNotes.filter((n) => notes.includes(n)));
    }
  });

  it('knows Damascus and Stockholm', () => {
    expect(practicalFor('SY', true)).toMatchObject({
      currency: 'SYP',
      drivesLeft: false,
      tapWaterFine: false,
      eu112: false,
      check112: true,
    });
    expect(practicalFor('SY', true)!.notes).toEqual([
      'carryCash',
      'tipTen',
      'bargain',
      'ramadan',
      'friday',
      'mosque',
      'shoesOff',
      'rightHand',
      'askPhoto',
    ]);
    expect(practicalFor('SY', false)!.notes).not.toContain('ramadan');
    expect(practicalFor('SE', true)).toMatchObject({
      currency: 'SEK',
      tapWaterFine: true,
      eu112: true,
      check112: false,
      notes: ['mostlyCard', 'tipRound', 'stateShops', 'shoesOff', 'publicAccess'],
    });
    expect(practicalFor('GB', false)!.drivesLeft).toBe(true);
    expect(practicalFor(null, false)).toBeNull();
    expect(practicalFor('ZZ', false)).toBeNull();
  });
});

describe('the phrases', () => {
  it('are there in every language, with the sound where the script differs', () => {
    for (const language of Object.keys(languages) as (keyof typeof phrases)[]) {
      expect(Object.keys(phrases[language])).toEqual([...phraseKeys]);
      const other = /[^\p{Script=Latin}\p{P}\p{Zs}\p{M}]/u.test(phrases[language].hello);
      expect(Boolean(phraseSounds[language]), language).toBe(other);
    }
  });
});
