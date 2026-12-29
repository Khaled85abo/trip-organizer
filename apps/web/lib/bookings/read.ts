import { bookingsInCalendar } from './calendar';
import { bookingsInHtml } from './markup';
import { mailParts, partText, type MailPart } from './mime';
import { bookingInPass } from './pass';
import type { Booking } from './types';
import { fileInZip } from './zip';

/** Files the page takes. The name counts too: many computers know no type for these. */
export const bookingFiles =
  '.eml,.mht,.mhtml,.html,.htm,.ics,.pkpass,.pdf,message/rfc822,text/calendar,text/html,application/vnd.apple.pkpass,application/pdf';
export const MAX_BOOKING_FILE = 25 * 1024 * 1024;

export interface ReadFile {
  bookings: Booking[];
  /** PDFs, the file itself or in the email: they can be kept as documents. */
  papers: File[];
  /** Outlook's own format and anything else the page does not know. */
  unknown: boolean;
}

export async function readBookings(file: File): Promise<ReadFile> {
  const nothing: ReadFile = { bookings: [], papers: [], unknown: false };
  if (file.size > MAX_BOOKING_FILE) return { ...nothing, unknown: true };
  const name = file.name.toLowerCase();
  const is = (type: string, ...ends: string[]) =>
    file.type.startsWith(type) || ends.some((end) => name.endsWith(end));

  if (is('application/pdf', '.pdf')) return { ...nothing, papers: [file] };
  if (is('text/calendar', '.ics')) return tidy(bookingsInCalendar(await file.text()));
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (is('application/vnd.apple.pkpass', '.pkpass')) return tidy(await inPass(bytes));
  if (is('message/rfc822', '.eml', '.mht', '.mhtml')) {
    const parts = mailParts(bytes);
    const found = await Promise.all(parts.map(inPart));
    return tidy(
      found.flat(),
      parts
        .filter((p) => p.type === 'application/pdf' || /\.pdf$/i.test(p.name ?? ''))
        .map(
          (p, i) =>
            new File([p.bytes], p.name ?? `${file.name.replace(/\.\w+$/, '')}-${i + 1}.pdf`, {
              type: 'application/pdf',
            }),
        ),
    );
  }
  if (is('text/html', '.html', '.htm')) return tidy(bookingsInHtml(await file.text()));
  return { ...nothing, unknown: true };
}

function inPart(part: MailPart): Booking[] | Promise<Booking[]> {
  const name = part.name?.toLowerCase() ?? '';
  if (part.type === 'text/html') return bookingsInHtml(partText(part));
  if (part.type === 'text/calendar' || name.endsWith('.ics'))
    return bookingsInCalendar(partText(part));
  if (part.type === 'application/vnd.apple.pkpass' || name.endsWith('.pkpass'))
    return inPass(part.bytes);
  return [];
}

async function inPass(bytes: Uint8Array<ArrayBuffer>): Promise<Booking[]> {
  const pass = await fileInZip(bytes, 'pass.json');
  if (!pass) return [];
  try {
    const found = bookingInPass(JSON.parse(new TextDecoder().decode(pass)));
    return found ? [found] : [];
  } catch {
    return [];
  }
}

const tidy = (bookings: Booking[], papers: File[] = []): ReadFile => ({
  bookings: withoutTwins(bookings).slice(0, 60),
  papers,
  unknown: false,
});

const at = (b: Booking) => b.start.instant ?? `${b.start.date} ${b.start.time ?? ''}`;

/**
 * The same thing twice is one booking: a flight has one entry for each
 * traveller, and an email often says it both in its text and in a calendar
 * file. What one leaves open the other may fill in.
 */
export function withoutTwins(bookings: Booking[]): Booking[] {
  const out: Booking[] = [];
  for (const b of bookings) {
    const twin = out.find(
      (o) =>
        (o.kind === b.kind || o.kind === 'other' || b.kind === 'other') &&
        at(o) === at(b) &&
        (!o.vehicle ||
          !b.vehicle ||
          o.vehicle.replace(/\s/g, '') === b.vehicle.replace(/\s/g, '')) &&
        (!o.title || !b.title || o.title === b.title || o.kind !== b.kind),
    );
    if (!twin) {
      out.push({ ...b });
      continue;
    }
    if (twin.kind === 'other') twin.kind = b.kind;
    for (const key of [
      'title',
      'end',
      'from',
      'to',
      'place',
      'operator',
      'vehicle',
      'reference',
      'phone',
    ] as const)
      Object.assign(twin, { [key]: twin[key] ?? b[key] });
    twin.cancelled ||= b.cancelled;
  }
  return out;
}
