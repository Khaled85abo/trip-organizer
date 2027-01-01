import { localeDirection } from '@trip-organizer/shared';

/**
 * Text that must read the same way in a left-to-right and a right-to-left
 * page (docs/05-design-system.md#internationalization--rtl). The marks are
 * Unicode isolates: invisible, and ignored by screen readers.
 *
 * In Arabic, "+46 70 123 45 67" would otherwise come out as "67 45 123 70 46+",
 * because the spaces between digit groups take the page's direction.
 */
const LRI = '⁦';
const FSI = '⁨';
const PDI = '⁩';

/** Always left to right: phone numbers, codes, addresses. */
export function ltr(text: string): string {
  return `${LRI}${text}${PDI}`;
}

/** Its own direction, from its first letter: a name or a place inside a sentence. */
export function isolate(text: string): string {
  return `${FSI}${text}${PDI}`;
}

/**
 * "From → to" for a route. Each place keeps its own direction, and the arrow
 * points the way the line reads: "Sandhamn ← Strömkajen" in Arabic.
 */
export function route(places: (string | undefined)[], locale: string): string {
  const arrow = localeDirection(locale) === 'rtl' ? ' ← ' : ' → ';
  return places
    .filter((p): p is string => Boolean(p))
    .map(isolate)
    .join(arrow);
}

/**
 * Words after each other with the language's own comma. `Intl.ListFormat` has
 * no such list: its units go without a comma in Russian, and the rest say "and".
 */
export function commaList(items: readonly string[], locale: string): string {
  return items.join(localeDirection(locale) === 'rtl' ? '، ' : ', ');
}

/** The same text for a voice: without the marks, and with a pause where the arrow stands. */
export function spokenText(text: string): string {
  return text.replace(/[\u2066-\u2069]/g, '').replace(/ [←→] /g, ', ');
}
