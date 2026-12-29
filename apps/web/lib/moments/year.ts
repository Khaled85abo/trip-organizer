/** A year as people write it: 1230, or 800 BC for a negative one. */
export function yearLabel(year: number, locale: string): string {
  const date = new Date(Date.UTC(2000, 6, 1));
  // JavaScript counts a year 0, which history does not: 800 BC is its −799.
  date.setUTCFullYear(year < 0 ? year + 1 : year);
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    ...(year < 0 ? { era: 'short' } : {}),
    calendar: 'gregory',
    timeZone: 'UTC',
  }).format(date);
}
