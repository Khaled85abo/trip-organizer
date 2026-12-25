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
