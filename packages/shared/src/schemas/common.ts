import { z } from 'zod';
import { isLanguage, productionLocales } from '../i18n/locales';

/** A language the app ships (i18n/locales.ts). */
export const languageSchema = z.enum(productionLocales);

/**
 * Translatable text: a default string plus optional per-language versions
 * (docs/07-data-model.md#design-rules, rule 7).
 */
/**
 * Unicode's embedding, override and isolate controls (U+202A–202E,
 * U+2066–2069). Nothing typed needs them, and they turn text around: a link
 * shown as one address opened another (docs/plans/security-review-2.md, S47).
 * The marks right-to-left writing uses (U+200E, U+200F) and the zero-width
 * joiners Persian needs stay.
 */
export const BIDI_CONTROLS = /[\u202A-\u202E\u2066-\u2069]/g;
export const stripBidiControls = (text: string) => text.replace(BIDI_CONTROLS, '');

export const translatableTextSchema = z.object({
  default: z.string().overwrite(stripBidiControls).trim().min(1).max(2000),
  i18n: z
    .partialRecord(languageSchema, z.string().overwrite(stripBidiControls).trim().max(2000))
    .optional(),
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
