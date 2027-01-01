import { zonedDateTimeToUtc } from '@trip-organizer/shared';
import { flightNumber, guessKind } from './guess';
import { booking, momentOf, oneLine, type Booking, type Moment } from './types';

/**
 * Calendar files (`.ics`): each event is one booking. A repeated event counts
 * once, as its first time. The description is not taken along: it often holds
 * codes and links that are nobody else's business.
 */
export function bookingsInCalendar(text: string): Booking[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const calledOff = lines.some((line) => /^METHOD:CANCEL\s*$/i.test(line));
  const out: Booking[] = [];
  let event: Map<string, Line> | null = null;
  // An alarm inside an event has a description and times of its own.
  let inner = 0;
  for (const raw of lines) {
    const line = parse(raw);
    if (!line) continue;
    if (line.name === 'BEGIN') {
      if (line.value.toUpperCase() === 'VEVENT') event = new Map();
      else if (event) inner++;
    } else if (line.name === 'END') {
      if (line.value.toUpperCase() === 'VEVENT') {
        const found = event ? fromEvent(event, calledOff) : null;
        if (found) out.push(found);
        event = null;
        inner = 0;
      } else if (inner) inner--;
    } else if (event && !inner && !event.has(line.name)) event.set(line.name, line);
  }
  return out;
}

interface Line {
  name: string;
  params: Record<string, string>;
  value: string;
}

function parse(raw: string): Line | null {
  const m =
    /^([A-Za-z0-9-]+)((?:;[A-Za-z0-9-]+=(?:"[^"]*"|[^";:,]*)(?:,(?:"[^"]*"|[^";:,]*))*)*):(.*)$/.exec(
      raw,
    );
  if (!m) return null;
  const params: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const p of m[2]!.matchAll(/;([A-Za-z0-9-]+)=(?:"([^"]*)"|([^;]*))/g))
    params[p[1]!.toUpperCase()] = p[2] ?? p[3] ?? '';
  return { name: m[1]!.toUpperCase(), params, value: m[3]! };
}

const plain = (line: Line | undefined, max?: number) =>
  oneLine(line?.value.replace(/\\n/gi, ' ').replace(/\\([\\;,])/g, '$1'), max);

function fromEvent(event: Map<string, Line>, calledOff: boolean): Booking | null {
  const start = moment(event.get('DTSTART'));
  if (!start) return null;
  const title = plain(event.get('SUMMARY'));
  const kind = guessKind(title ?? '');
  const end = moment(event.get('DTEND')) ?? later(start, event.get('DURATION')?.value);
  const place = placeOf(plain(event.get('LOCATION'), 320));
  const geo = /^\s*(-?\d{1,2}(?:\.\d+)?);(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(
    event.get('GEO')?.value ?? '',
  );
  return booking(kind, start, {
    title,
    // Whole days: the end is the day after, which says nothing new.
    end: start.time ? end : null,
    place: place && geo ? { ...place, geo: { lat: Number(geo[1]), lng: Number(geo[2]) } } : place,
    vehicle: kind === 'flight' ? flightNumber(title ?? '') : null,
    cancelled: calledOff || event.get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED',
  });
}

function placeOf(text: string | null): Booking['place'] {
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return null;
  const [name = '', ...rest] = text.split(',').map((s) => s.trim());
  const address = oneLine(rest.filter(Boolean).join(', '), 200);
  return name ? { name: oneLine(name)!, ...(address ? { address } : {}) } : null;
}

/** `20270618`, `20270618T081500Z`, or with the event's own zone beside it. */
function moment(line: Line | undefined): Moment | null {
  const m = /^\s*(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?\s*$/.exec(line?.value ?? '');
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const written = momentOf(m[4] ? `${date}T${m[4]}:${m[5]}${m[7] ?? ''}` : date);
  const zone = zoneOf(line!.params.TZID);
  if (!written?.time || written.instant || !zone) return written;
  return { ...written, instant: zonedDateTimeToUtc(date, written.time, zone).toISOString() };
}

/** Outlook writes Windows' names for zones. */
const windows: Record<string, string> = {
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'FLE Standard Time': 'Europe/Helsinki',
  'GTB Standard Time': 'Europe/Athens',
  'E. Europe Standard Time': 'Europe/Chisinau',
  'Turkey Standard Time': 'Europe/Istanbul',
  'Russian Standard Time': 'Europe/Moscow',
  'Middle East Standard Time': 'Asia/Beirut',
  'Syria Standard Time': 'Asia/Damascus',
  'Jordan Standard Time': 'Asia/Amman',
  'Egypt Standard Time': 'Africa/Cairo',
  'Israel Standard Time': 'Asia/Jerusalem',
  'Arab Standard Time': 'Asia/Riyadh',
  'Arabic Standard Time': 'Asia/Baghdad',
  'Arabian Standard Time': 'Asia/Dubai',
  'Iran Standard Time': 'Asia/Tehran',
  'Morocco Standard Time': 'Africa/Casablanca',
  'India Standard Time': 'Asia/Kolkata',
  'SE Asia Standard Time': 'Asia/Bangkok',
  'China Standard Time': 'Asia/Shanghai',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'Pacific Standard Time': 'America/Los_Angeles',
};
function zoneOf(id: string | undefined): string | null {
  if (!id) return null;
  // Some calendars put their own path before the name.
  for (const zone of [windows[id], id, id.split('/').slice(-2).join('/')]) {
    if (!zone) continue;
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return zone;
    } catch {
      // Not a name this phone knows.
    }
  }
  return null;
}

/** `PT1H30M`, `P1D` */
function later(start: Moment, duration: string | undefined): Moment | null {
  const m = /^\s*P(?:(\d{1,3})D)?(?:T(?:(\d{1,3})H)?(?:(\d{1,4})M)?(?:\d+S)?)?\s*$/i.exec(
    duration ?? '',
  );
  if (!m || !start.time) return null;
  const minutes = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  if (!minutes) return null;
  const wall = new Date(
    Date.parse(`${start.date}T${start.time}:00Z`) + minutes * 60_000,
  ).toISOString();
  return {
    date: wall.slice(0, 10),
    time: wall.slice(11, 16),
    instant: start.instant
      ? new Date(Date.parse(start.instant) + minutes * 60_000).toISOString()
      : null,
  };
}
