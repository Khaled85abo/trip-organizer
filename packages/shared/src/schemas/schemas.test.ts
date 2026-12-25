import { describe, expect, it } from 'vitest';
import {
  intlLocale,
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
  });

  it('ships Arabic, and narrows any locale to a language it ships', () => {
    expect(productionLocales).toEqual(['en', 'sv', 'ar']);
    expect(messagesLocale('ar')).toBe('ar');
    expect(toLanguage('sv-SE')).toBe('sv');
    expect(toLanguage('ar-SY')).toBe('ar');
    expect(toLanguage('de', 'sv')).toBe('sv');
    expect(toLanguage(undefined)).toBe('en');
    expect(intlLocale('ar')).toBe('ar');
    expect(languageSchema.safeParse('ar').success).toBe(true);
    expect(languageSchema.safeParse('en-XB').success).toBe(false);
  });

  it('picks organizer text in Arabic when it has a version, else the default', () => {
    const text = { default: 'Lunch', i18n: { ar: 'غداء' } };
    expect(pickText(text, 'ar')).toBe('غداء');
    expect(pickText(text, 'sv')).toBe('Lunch');
    expect(pickText(text, 'de')).toBe('Lunch');
  });
});

describe('role names', () => {
  it('builds per-trip role names and refuses injection', () => {
    expect(tripRoleName('a1B2', 'organizers')).toBe('trip_a1B2_organizers');
    expect(groupHelpersRoleName('a1', 'g2')).toBe('trip_a1_group_g2_helpers');
    expect(() => tripRoleName('x_y', 'members')).toThrow();
  });
});
