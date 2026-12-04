/**
 * Locales. English and Swedish ship first. `en-XB` is a pseudo-RTL locale:
 * English text in a right-to-left layout, so RTL bugs surface before Arabic
 * translations exist (ADR-0005). Arabic (`ar`) joins in Phase 5.
 */
export const productionLocales = ['en', 'sv'] as const;
export const pseudoLocales = ['en-XB'] as const;
export const allLocales = [...productionLocales, ...pseudoLocales] as const;

export type Locale = (typeof allLocales)[number];
export type Direction = 'ltr' | 'rtl';

export const defaultLocale: Locale = 'en';

const rtlLanguages = new Set(['ar', 'he', 'fa', 'ur']);

export function localeDirection(locale: string): Direction {
  if ((pseudoLocales as readonly string[]).includes(locale)) return 'rtl';
  return rtlLanguages.has(locale.split('-')[0]!) ? 'rtl' : 'ltr';
}

/** Which message catalogue a locale reads from. Pseudo locales reuse English. */
export function messagesLocale(locale: Locale): (typeof productionLocales)[number] {
  return locale === 'en-XB' ? 'en' : locale;
}
