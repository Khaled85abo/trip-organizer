/**
 * Languages (docs/plans/languages.md). One row per language the app speaks;
 * everything else (routes, pickers, emails, schemas, exports) reads this
 * table. Adding a language is a row here plus its words: the message
 * catalogue, the guide, the email strings and the sign-in pages.
 *
 * - `name`: the language's name in itself.
 * - `intl`: the `Intl` locale for dates and numbers written outside the web
 *   app (emails, exports). When it carries Unicode extensions (`fa-u-ca-…`),
 *   the web app formats with it too (apps/web/lib/i18n/intlDefaults.ts): Persian
 *   would otherwise get the Persian solar calendar, which no ticket matches.
 * - `script`: which of the themes' font pairs it needs (latin, arabic, cyrillic).
 * - `reviewed`: a native speaker has read the allergy, consent and safety
 *   wording (docs/plans/languages.md, 6.1). Until then the app says it is
 *   machine translated and shows allergens and diets with the English beside.
 *
 * `en-XB` is a pseudo-RTL locale: English text in a right-to-left layout, so
 * RTL bugs surface in development without reading the language (ADR-0005).
 */
export const languages = {
  en: { name: 'English', dir: 'ltr', intl: 'en-GB', script: 'latin', reviewed: true },
  sv: { name: 'Svenska', dir: 'ltr', intl: 'sv-SE', script: 'latin', reviewed: true },
  ar: { name: 'العربية', dir: 'rtl', intl: 'ar', script: 'arabic', reviewed: false },
  fi: { name: 'Suomi', dir: 'ltr', intl: 'fi-FI', script: 'latin', reviewed: false },
  fa: {
    name: 'فارسی',
    dir: 'rtl',
    intl: 'fa-u-ca-gregory-nu-latn',
    script: 'arabic',
    reviewed: false,
  },
  fr: { name: 'Français', dir: 'ltr', intl: 'fr-FR', script: 'latin', reviewed: false },
  de: { name: 'Deutsch', dir: 'ltr', intl: 'de-DE', script: 'latin', reviewed: false },
  tr: { name: 'Türkçe', dir: 'ltr', intl: 'tr-TR', script: 'latin', reviewed: false },
  es: { name: 'Español', dir: 'ltr', intl: 'es-ES', script: 'latin', reviewed: false },
  ru: { name: 'Русский', dir: 'ltr', intl: 'ru-RU', script: 'cyrillic', reviewed: false },
} as const satisfies Record<
  string,
  { name: string; dir: Direction; intl: string; script: Script; reviewed: boolean }
>;

export type Language = keyof typeof languages;
export const productionLocales = Object.keys(languages) as [Language, ...Language[]];
export const pseudoLocales = ['en-XB'] as const;
export const allLocales = [...productionLocales, ...pseudoLocales] as const;

export type Locale = Language | (typeof pseudoLocales)[number];
export type Direction = 'ltr' | 'rtl';
export type Script = 'latin' | 'arabic' | 'cyrillic';

export const defaultLocale: Locale = 'en';

/** Languages written in Arabic script: they take the themes' Arabic font pair. */
export const arabicScriptLanguages = productionLocales.filter(
  (l) => languages[l].script === 'arabic',
);

/** Languages written in Cyrillic: they take the themes' Cyrillic font pair. */
export const cyrillicScriptLanguages = productionLocales.filter(
  (l) => languages[l].script === 'cyrillic',
);

/** Whether a native speaker has reviewed the language's safety wording. */
export function isReviewed(locale: string): boolean {
  const lang = locale.split('-')[0];
  return isLanguage(lang) ? languages[lang].reviewed : true;
}

/**
 * The `Intl` locale the web app formats with, when it differs from the route's:
 * only for languages whose `intl` carries Unicode extensions (Persian's
 * Gregorian calendar and Western digits). Anything else keeps its own locale.
 */
export function formattingLocale(locale: string): string {
  if (!isLanguage(locale)) return locale;
  const intl: string = languages[locale].intl;
  return intl.startsWith(`${locale}-u-`) ? intl : locale;
}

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
