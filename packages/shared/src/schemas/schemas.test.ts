import { describe, expect, it } from 'vitest';
import {
  arabicScriptLanguages,
  cyrillicScriptLanguages,
  formattingLocale,
  intlLocale,
  isReviewed,
  localeDirection,
  messagesLocale,
  productionLocales,
  toLanguage,
} from '../i18n/locales';
import { groupHelpersRoleName, tripRoleName } from '../roles';
import { languageSchema, pickText } from './common';
import { createTripInputSchema } from './trip';

const valid = {
  title: { default: 'Team kick-off' },
  startDate: '2027-06-18',
  endDate: '2027-06-20',
  timeZone: 'Europe/Stockholm',
  theme: { id: 'archipelago' },
};

describe('createTripInputSchema', () => {
  it('accepts a valid trip and defaults the mode to auto', () => {
    expect(createTripInputSchema.parse(valid).theme.mode).toBe('auto');
  });

  it('rejects a trip that ends before it starts', () => {
    expect(createTripInputSchema.safeParse({ ...valid, endDate: '2027-06-17' }).success).toBe(
      false,
    );
  });

  it('rejects unknown time zones and non-trip themes', () => {
    expect(createTripInputSchema.safeParse({ ...valid, timeZone: 'Mars/Olympus' }).success).toBe(
      false,
    );
    expect(createTripInputSchema.safeParse({ ...valid, theme: { id: 'home' } }).success).toBe(
      false,
    );
  });
});

describe('translatable text', () => {
  it('prefers the language version and falls back to the default', () => {
    const text = { default: 'Lunch', i18n: { sv: 'Lunch på bryggan' } };
    expect(pickText(text, 'sv')).toBe('Lunch på bryggan');
    expect(pickText(text, 'en-XB')).toBe('Lunch');
  });
});

describe('locales', () => {
  it('lays out the pseudo-RTL locale right to left with English messages', () => {
    expect(localeDirection('en-XB')).toBe('rtl');
    expect(messagesLocale('en-XB')).toBe('en');
    expect(localeDirection('ar')).toBe('rtl');
    expect(localeDirection('sv')).toBe('ltr');
    expect(localeDirection('fa')).toBe('rtl');
    expect(localeDirection('fi')).toBe('ltr');
    expect(localeDirection('ru')).toBe('ltr');
  });

  it('ships ten languages, and narrows any locale to a language it ships', () => {
    expect(productionLocales).toEqual(['en', 'sv', 'ar', 'fi', 'fa', 'fr', 'de', 'tr', 'es', 'ru']);
    expect(messagesLocale('ar')).toBe('ar');
    expect(toLanguage('sv-SE')).toBe('sv');
    expect(toLanguage('ar-SY')).toBe('ar');
    expect(toLanguage('de-AT')).toBe('de');
    expect(toLanguage('pl', 'sv')).toBe('sv');
    expect(toLanguage(undefined)).toBe('en');
    expect(intlLocale('ar')).toBe('ar');
    expect(intlLocale('ru')).toBe('ru-RU');
    expect(languageSchema.safeParse('ar').success).toBe(true);
    expect(languageSchema.safeParse('en-XB').success).toBe(false);
  });

  it('formats Persian with Gregorian dates and Western digits, and leaves the rest alone', () => {
    expect(intlLocale('fa')).toBe('fa-u-ca-gregory-nu-latn');
    expect(formattingLocale('fa')).toBe('fa-u-ca-gregory-nu-latn');
    expect(formattingLocale('en')).toBe('en');
    expect(formattingLocale('fi')).toBe('fi');
    expect(formattingLocale('tr')).toBe('tr');
    expect(formattingLocale('en-XB')).toBe('en-XB');
  });

  it('knows which languages a native speaker has reviewed', () => {
    expect(isReviewed('sv')).toBe(true);
    expect(isReviewed('en-XB')).toBe(true);
    expect(isReviewed('ar')).toBe(false);
    expect(isReviewed('fa')).toBe(false);
    expect(isReviewed('ru')).toBe(false);
    expect(arabicScriptLanguages).toEqual(['ar', 'fa']);
    expect(cyrillicScriptLanguages).toEqual(['ru']);
  });

  it('picks organizer text in Arabic when it has a version, else the default', () => {
    const text = { default: 'Lunch', i18n: { ar: 'غداء' } };
    expect(pickText(text, 'ar')).toBe('غداء');
    expect(pickText(text, 'sv')).toBe('Lunch');
    expect(pickText(text, 'pl')).toBe('Lunch');
  });
});

describe('role names', () => {
  it('builds per-trip role names and refuses injection', () => {
    expect(tripRoleName('a1B2', 'organizers')).toBe('trip_a1B2_organizers');
    expect(groupHelpersRoleName('a1', 'g2')).toBe('trip_a1_group_g2_helpers');
    expect(() => tripRoleName('x_y', 'members')).toThrow();
  });
});
