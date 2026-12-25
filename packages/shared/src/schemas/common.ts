import { z } from 'zod';
import { isLanguage, productionLocales } from '../i18n/locales';

/** A language the app ships (i18n/locales.ts). */
export const languageSchema = z.enum(productionLocales);

/**
 * Translatable text: a default string plus optional per-language versions
 * (docs/07-data-model.md#design-rules, rule 7).
 */
export const translatableTextSchema = z.object({
  default: z.string().trim().min(1).max(2000),
  i18n: z.partialRecord(languageSchema, z.string().trim().max(2000)).optional(),
});
export type TranslatableText = z.infer<typeof translatableTextSchema>;

/** Picks the best text for a language, falling back to the default. */
export function pickText(text: TranslatableText | null | undefined, locale: string): string {
  if (!text) return '';
  const lang = locale.split('-')[0];
  return (isLanguage(lang) && text.i18n?.[lang]) || text.default;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const timeZoneSchema = z.string().refine(isValidTimeZone, 'Unknown time zone');

export const modePreferenceSchema = z.enum(['auto', 'light', 'dark']);
