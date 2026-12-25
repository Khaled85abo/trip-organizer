import { Readable } from 'node:stream';
import { crc32 } from 'node:zlib';

/**
 * A streaming ZIP writer for "Download all" (docs/04-features.md#photos-and-videos).
 * Files are stored, not compressed (photos and videos are compressed already),
 * so the archive streams out as it is read, with a data descriptor after each
 * file. ZIP64 throughout, so a trip with a few gigabytes of video still opens.
 * Names are UTF-8 (flag bit 11): "Lunch at Sjökrogen" stays readable.
 */
export interface ZipEntry {
  /** Path inside the archive, with `/` between folders. */
  name: string;
  date: Date;
  /** The bytes: a buffer, or a stream opened when the entry's turn comes. */
  open: () => Promise<Readable | Buffer | null>;
}

const FLAGS = 0x0808; // data descriptor + UTF-8 names
const VERSION = 45; // ZIP64
const MADE_BY = (3 << 8) | VERSION; // Unix, so the file mode below applies

function dosDateTime(date: Date) {
  const y = Math.max(1980, date.getFullYear());
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
    date: ((y - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

function u16(n: number) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(n);
  return b;
}
function u32(n: number) {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
}
function u64(n: bigint | number) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
}

/** Makes names safe inside an archive: no absolute paths, no "..", no control characters. */
export function safeZipPath(path: string): string {
  return path
    .split('/')
    .map((part) =>
      [...part]
        .filter((ch) => ch.charCodeAt(0) > 0x1f && ch !== '\\')
        .join('')
        .replace(/[<>:"|?*]/g, '_')
        .trim()
        .slice(0, 120),
    )
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
}

export async function* zipStream(entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>) {
  let offset = 0n;
  const central: Buffer[] = [];
  let count = 0n;

  for await (const entry of entries) {
    const body = await entry.open();
    if (!body) continue;
    const name = Buffer.from(safeZipPath(entry.name), 'utf8');
    const { time, date } = dosDateTime(entry.date);
    const headerOffset = offset;

    // Local header: sizes follow in the data descriptor; the ZIP64 extra holds zeros.
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(VERSION),
      u16(FLAGS),
      u16(0),
      u16(time),
      u16(date),
      u32(0),
      u32(0xffffffff),
      u32(0xffffffff),
      u16(name.length),
      u16(20),
      name,
      u16(0x0001),
      u16(16),
      u64(0),
      u64(0),
    ]);
    yield local;
    offset += BigInt(local.length);

    let crc = 0;
    let size = 0n;
    const chunks = Buffer.isBuffer(body) ? [body] : body;
    try {
      for await (const chunk of chunks as AsyncIterable<Buffer>) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        crc = crc32(buf, crc);
        size += BigInt(buf.length);
        yield buf;
      }
    } finally {
      // A download that stops midway must not keep the file (an S3 socket) open
      // (docs/plans/security-review-2.md, S31).
      if (!Buffer.isBuffer(body)) (body as { destroy?: () => void }).destroy?.();
    }
    offset += size;

    const descriptor = Buffer.concat([u32(0x08074b50), u32(crc), u64(size), u64(size)]);
    yield descriptor;
    offset += BigInt(descriptor.length);

    central.push(
      Buffer.concat([
        u32(0x02014b50),
        u16(MADE_BY),
        u16(VERSION),
        u16(FLAGS),
        u16(0),
        u16(time),
        u16(date),
        u32(crc),
        u32(0xffffffff),
        u32(0xffffffff),
        u16(name.length),
        u16(28),
        u16(0),
        u16(0),
        u16(0),
        u32((0o100644 << 16) >>> 0),
        u32(0xffffffff),
        name,
        u16(0x0001),
        u16(24),
        u64(size),
        u64(size),
        u64(headerOffset),
      ]),
    );
    count += 1n;
  }

  const centralStart = offset;
  let centralSize = 0n;
  for (const record of central) {
    yield record;
    centralSize += BigInt(record.length);
  }
  const zip64End = offset + centralSize;
  yield Buffer.concat([
    u32(0x06064b50),
    u64(44),
    u16(MADE_BY),
    u16(VERSION),
    u32(0),
    u32(0),
    u64(count),
    u64(count),
    u64(centralSize),
    u64(centralStart),
    // ZIP64 end of central directory locator, then the classic end record pointing to it.
    u32(0x07064b50),
    u32(0),
    u64(zip64End),
    u32(1),
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(0xffff),
    u16(0xffff),
    u32(0xffffffff),
    u32(0xffffffff),
    u16(0),
  ]);
}

export function zipReadable(entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>): Readable {
  return Readable.from(zipStream(entries), { objectMode: false });
}
