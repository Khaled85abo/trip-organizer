/**
 * Emails saved as files (`.eml`) and pages saved with everything in them
 * (`.mhtml`): just enough of MIME to find the parts a booking can be in.
 * Broken mail is common, so nothing here throws; what cannot be read is left out.
 */
export interface MailPart {
  type: string;
  name: string | null;
  bytes: Uint8Array<ArrayBuffer>;
  charset: string;
}

const MAX_PARTS = 100;
const MAX_DEPTH = 6;

export function mailParts(bytes: Uint8Array): MailPart[] {
  const parts: MailPart[] = [];
  walk(latin1(bytes), 0, parts);
  return parts;
}

export const partText = (part: MailPart) => decode(part.bytes, part.charset);

/** One character for each byte, so that offsets and bytes stay the same thing. */
function latin1(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return text;
}
const bytesOf = (binary: string) => {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 0xff;
  return bytes;
};
function decode(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function walk(raw: string, depth: number, out: MailPart[]) {
  if (depth > MAX_DEPTH || out.length >= MAX_PARTS) return;
  const gap = /\r?\n\r?\n/.exec(raw);
  const headers = headersOf(gap ? raw.slice(0, gap.index) : raw);
  const body = gap ? raw.slice(gap.index + gap[0].length) : '';
  const content = parameters(headers.get('content-type') ?? 'text/plain');
  const type = content.value.toLowerCase();

  if (type.startsWith('multipart/')) {
    const boundary = content.params.boundary;
    if (!boundary) return;
    const pieces = body.split(`--${boundary}`);
    for (const piece of pieces.slice(1)) {
      if (piece.startsWith('--')) break;
      walk(piece.replace(/^[ \t]*\r?\n/, '').replace(/\r?\n$/, ''), depth + 1, out);
    }
    return;
  }

  const encoding = (headers.get('content-transfer-encoding') ?? '').trim().toLowerCase();
  const plain =
    encoding === 'base64' ? unbase64(body) : encoding === 'quoted-printable' ? unquote(body) : body;
  if (type === 'message/rfc822') return walk(plain, depth + 1, out);

  const disposition = parameters(headers.get('content-disposition') ?? '');
  const name = disposition.params.filename ?? content.params.name ?? null;
  out.push({
    type,
    name: name ? words(name) : null,
    bytes: bytesOf(plain),
    charset: content.params.charset ?? 'utf-8',
  });
}

function headersOf(raw: string): Map<string, string> {
  const headers = new Map<string, string>();
  // A line that starts with a space goes on from the one before.
  for (const line of raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const at = line.indexOf(':');
    if (at < 1) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    if (!headers.has(key)) headers.set(key, line.slice(at + 1).trim());
  }
  return headers;
}

/** `text/html; charset="utf-8"; name*=UTF-8''Biljett%20%C3%A5r.pdf` */
function parameters(header: string): { value: string; params: Record<string, string> } {
  const params: Record<string, string> = Object.create(null) as Record<string, string>;
  const pieces: Record<string, string> = Object.create(null) as Record<string, string>;
  const [value = ''] = header.split(';');
  for (const m of header
    .slice(value.length)
    .matchAll(/;\s*([\w-]+)(\*\d+)?(\*)?\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;\s]*))/g)) {
    const key = m[1]!.toLowerCase();
    let text = m[4] !== undefined ? m[4].replace(/\\(.)/g, '$1') : (m[5] ?? '');
    if (m[3]) {
      const coded = /^([\w-]*)'[^']*'(.*)$/.exec(text);
      text = percent(coded ? coded[2]! : text, coded?.[1] || 'utf-8');
    }
    // A long name can come in numbered pieces.
    if (m[2]) pieces[key] = (pieces[key] ?? '') + text;
    else params[key] = text;
  }
  return { value: value.trim(), params: { ...pieces, ...params } };
}

const percent = (text: string, charset: string) =>
  decode(
    bytesOf(
      text.replace(/%([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))),
    ),
    charset,
  );

/** `=?UTF-8?B?…?=` in a file's name. */
function words(text: string): string {
  return text
    .replace(/(\?=)\s+(=\?)/g, '$1$2')
    .replace(
      /=\?([\w-]+)\?([bq])\?([^?]*)\?=/gi,
      (_, charset: string, how: string, coded: string) =>
        decode(
          bytesOf(how.toLowerCase() === 'b' ? unbase64(coded) : unquote(coded.replace(/_/g, ' '))),
          charset,
        ),
    );
}

function unbase64(text: string): string {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  try {
    return atob(clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0)));
  } catch {
    return '';
  }
}
const unquote = (text: string) =>
  text
    .replace(/[ \t]+(\r?\n)/g, '$1')
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9a-f]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
