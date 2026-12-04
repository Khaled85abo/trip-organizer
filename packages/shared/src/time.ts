/**
 * Time-zone helpers. Timestamps are stored as UTC; every trip has an IANA
 * time zone (docs/07-data-model.md#design-rules, rule 6).
 */

/** Offset of `timeZone` from UTC at the given instant, in milliseconds (local − UTC). */
export function timeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(utcMs));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** The UTC instant of local midnight on a calendar date (`YYYY-MM-DD`) in `timeZone`. */
export function zonedDateToUtc(isoDate: string, timeZone: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const guess = Date.UTC(y, m - 1, d);
  const offset = timeZoneOffsetMs(guess, timeZone);
  let utc = guess - offset;
  // Across a DST change the offset at the result can differ from the guess.
  const corrected = timeZoneOffsetMs(utc, timeZone);
  if (corrected !== offset) utc = guess - corrected;
  return new Date(utc);
}

/** The calendar date (`YYYY-MM-DD`) of an instant as seen in `timeZone`. */
export function utcToZonedDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * The UTC instant of a local wall-clock time (`HH:mm`) on a calendar date in
 * `timeZone`. A time that does not exist (skipped by a DST change) resolves to
 * the instant one offset later, as calendars do.
 */
export function zonedDateTimeToUtc(isoDate: string, time: string, timeZone: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = timeZoneOffsetMs(guess, timeZone);
  let utc = guess - offset;
  const corrected = timeZoneOffsetMs(utc, timeZone);
  if (corrected !== offset) utc = guess - corrected;
  return new Date(utc);
}

/** The local wall-clock time (`HH:mm`, 24 h) of an instant in `timeZone`. */
export function utcToZonedTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

/** Every calendar date from `start` to `end` inclusive (`YYYY-MM-DD`), at most 60 days. */
export function calendarDays(start: string, end: string): string[] {
  const days: string[] = [];
  const cursor = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  while (cursor <= last && days.length < 60) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}
