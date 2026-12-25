import { IntlMessageFormat } from 'intl-messageformat';
import { describe, expect, it } from 'vitest';
import { installIntlDefaults, mapLocales } from './intlDefaults';

const june11 = new Date('2027-06-11T09:30:00Z');

describe('Intl defaults per language', () => {
  installIntlDefaults();

  it('gives Persian Gregorian dates and Western digits', () => {
    const date = new Intl.DateTimeFormat('fa', {
      dateStyle: 'long',
      timeZone: 'Europe/Stockholm',
    }).format(june11);
    expect(date).toContain('2027');
    expect(date).toContain('11');
    expect(date).not.toMatch(/[۰-۹]/);
    expect(new Intl.NumberFormat('fa').format(12)).toBe('12');
  });

  it('reaches numbers inside messages, as next-intl formats them', () => {
    const message = new IntlMessageFormat('{n, plural, one {# نفر} other {# نفر}}', 'fa');
    expect(message.format({ n: 3 })).toBe('3 نفر');
  });

  it('leaves every other locale alone', () => {
    expect(mapLocales('en')).toBe('en');
    expect(mapLocales('ar')).toBe('ar');
    expect(mapLocales('sv-SE')).toBe('sv-SE');
    expect(mapLocales(['fa', 'en'])).toEqual(['fa-u-ca-gregory-nu-latn', 'en']);
    expect(mapLocales(undefined)).toBeUndefined();
    expect(new Intl.NumberFormat('ar').format(12)).toBe('12');
  });

  it('keeps the constructors usable and installs once', () => {
    installIntlDefaults();
    expect(new Intl.DateTimeFormat('fa')).toBeInstanceOf(Intl.DateTimeFormat);
    expect(Intl.DateTimeFormat.supportedLocalesOf(['fa'])).toEqual(['fa']);
    // Called without `new`, as some libraries still do.
    expect(Intl.NumberFormat('fa').format(7)).toBe('7');
  });
});
