import { describe, expect, it } from 'vitest';
import { languages } from '../i18n/locales';
import { countries, countryInfo, countryOfTimeZone, destinationLanguage } from './countries';

describe('destination country', () => {
  it('reads the country from the trip time zone', () => {
    expect(countryOfTimeZone('Asia/Damascus')).toBe('SY');
    expect(countryOfTimeZone('Europe/Stockholm')).toBe('SE');
    expect(countryOfTimeZone('Asia/Istanbul')).toBe('TR');
    expect(countryOfTimeZone('Europe/Kiev')).toBe('UA');
    expect(countryOfTimeZone('Mars/Olympus')).toBeNull();
    expect(countryOfTimeZone(undefined)).toBeNull();
  });

  it('gives the language a waiter reads, English where none of the ten is spoken', () => {
    expect(destinationLanguage('Asia/Damascus')).toBe('ar');
    expect(destinationLanguage('Asia/Tehran')).toBe('fa');
    expect(destinationLanguage('Europe/Helsinki')).toBe('fi');
    expect(destinationLanguage('Europe/Rome')).toBe('en');
    expect(destinationLanguage('Nowhere/Else')).toBe('en');
  });

  it('knows plugs and the shape of the day', () => {
    expect(countryInfo('GB')?.plugs).toEqual(['G']);
    expect(countryInfo('SY')).toMatchObject({ friday: true, ramadan: true });
    expect(countryInfo('SE')?.friday).toBeUndefined();
  });

  it('only names languages the app has, and every zone has a country row', () => {
    for (const info of Object.values(countries)) {
      if (info.language) expect(Object.keys(languages)).toContain(info.language);
      expect(info.plugs.length).toBeGreaterThan(0);
      for (const plug of info.plugs) expect(plug).toMatch(/^[A-O]$/);
    }
    for (const zone of Intl.supportedValuesOf('timeZone')) {
      const country = countryOfTimeZone(zone);
      if (country) expect(countries[country], zone).toBeDefined();
    }
  });
});
