/**
 * Languages (docs/plans/languages.md). One row per language the app speaks;
 * everything else (routes, pickers, emails, schemas, exports) reads this
 * table. Adding a language is a row here plus its words: the message
 * catalogue, the guide, the email strings and the sign-in pages.
 *
 * `en-XB` is a pseudo-RTL locale: English text in a right-to-left layout, so
 * RTL bugs surface in development without reading the language (ADR-0005).
 */
export const languages = {
  en: { name: 'English', dir: 'ltr', intl: 'en-GB' },
  sv: { name: 'Svenska', dir: 'ltr', intl: 'sv-SE' },
  ar: { name: 'العربية', dir: 'rtl', intl: 'ar' },
} as const satisfies Record<string, { name: string; dir: Direction; intl: string }>;

export type Language = keyof typeof languages;
export const productionLocales = Object.keys(languages) as [Language, ...Language[]];
export const pseudoLocales = ['en-XB'] as const;
export const allLocales = [...productionLocales, ...pseudoLocales] as const;

export type Locale = Language | (typeof pseudoLocales)[number];
export type Direction = 'ltr' | 'rtl';

export const defaultLocale: Locale = 'en';

const rtlLanguages = new Set(['ar', 'he', 'fa', 'ur', 'ckb', 'ps']);

export function localeDirection(locale: string): Direction {
  if ((pseudoLocales as readonly string[]).includes(locale)) return 'rtl';
  return rtlLanguages.has(locale.split('-')[0]!) ? 'rtl' : 'ltr';
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

/**
 * The language behind any locale-like value: `en-XB` and `sv-SE` give their
 * language, anything unknown the fallback. For emails, exports and other
 * words chosen outside the message catalogues.
 */
export function toLanguage(value: unknown, fallback: Language = 'en'): Language {
  if (typeof value !== 'string') return fallback;
  const lang = value.split('-')[0];
  return isLanguage(lang) ? lang : fallback;
}

/** Which message catalogue a locale reads from. Pseudo locales reuse English. */
export function messagesLocale(locale: Locale): Language {
  return toLanguage(locale);
}

/** The `Intl` locale for dates and numbers written outside the web app (emails, exports). */
export function intlLocale(language: Language): string {
  return languages[language].intl;
}
