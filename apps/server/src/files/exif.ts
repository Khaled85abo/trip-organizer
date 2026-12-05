/**
 * When a photo was taken, from its EXIF block (docs/06-architecture.md#files).
 * Images are re-encoded without metadata, so the date is read first and kept
 * on the photo: years later, a memory needs its date, not its GPS position.
 * Only the date is read; nothing else from EXIF is kept.
 *
 * EXIF is a TIFF structure: a byte-order mark, then directories (IFDs) of
 * 12-byte entries. The capture date is `DateTimeOriginal` (0x9003) in the
 * Exif sub-directory, as "YYYY:MM:DD HH:MM:SS" with an optional offset in
 * `OffsetTimeOriginal` (0x9011); `DateTime` (0x0132) in IFD0 is the fallback.
 */
const EXIF_IFD_POINTER = 0x8769;
const DATE_TIME = 0x0132;
const DATE_TIME_ORIGINAL = 0x9003;
const OFFSET_TIME_ORIGINAL = 0x9011;
const ASCII = 2;
const LONG = 4;

export function exifTakenAt(exif: Buffer | undefined): string | undefined {
  if (!exif || exif.length < 14) return undefined;
  try {
    // sharp hands over the APP1 payload with or without its "Exif\0\0" header.
    const start = exif.subarray(0, 6).toString('latin1') === 'Exif\0\0' ? 6 : 0;
    const tiff = exif.subarray(start);
    const order = tiff.subarray(0, 2).toString('latin1');
    if (order !== 'II' && order !== 'MM') return undefined;
    const le = order === 'II';
    const u16 = (at: number) => (le ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
    const u32 = (at: number) => (le ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
    if (u16(2) !== 42) return undefined;

    const readIfd = (offset: number) => {
      const tags = new Map<number, { type: number; count: number; valueAt: number }>();
      if (offset + 2 > tiff.length) return tags;
      const count = Math.min(u16(offset), 512);
      for (let i = 0; i < count; i++) {
        const at = offset + 2 + i * 12;
        if (at + 12 > tiff.length) break;
        const type = u16(at + 2);
        const n = u32(at + 4);
        // Values over four bytes live elsewhere; the entry holds their offset.
        const size = type === ASCII ? n : type === LONG ? 4 * n : 0;
        tags.set(u16(at), { type, count: n, valueAt: size > 4 ? u32(at + 8) : at + 8 });
      }
      return tags;
    };
    const ascii = (tag?: { type: number; count: number; valueAt: number }) => {
      if (!tag || tag.type !== ASCII || tag.valueAt + tag.count > tiff.length) return undefined;
      return tiff
        .subarray(tag.valueAt, tag.valueAt + tag.count)
        .toString('latin1')
        .replace(/\0+$/, '')
        .trim();
    };

    const ifd0 = readIfd(u32(4));
    const pointer = ifd0.get(EXIF_IFD_POINTER);
    const exifIfd = pointer && pointer.type === LONG ? readIfd(u32(pointer.valueAt)) : new Map();
    const value = ascii(exifIfd.get(DATE_TIME_ORIGINAL)) ?? ascii(ifd0.get(DATE_TIME));
    const offset = ascii(exifIfd.get(OFFSET_TIME_ORIGINAL));
    return toIso(value, offset);
  } catch {
    return undefined;
  }
}

/** "2026:12:07 14:03:22" (+ "+01:00") as an ISO instant; a date without offset is read as UTC. */
export function toIso(value: string | undefined, offset?: string): string | undefined {
  const m = value?.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s] = m;
  if (y === '0000') return undefined;
  const zone = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : 'Z';
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${zone}`);
  const year = date.getUTCFullYear();
  return Number.isNaN(date.getTime()) || year < 1900 || year > 2200
    ? undefined
    : date.toISOString();
}
