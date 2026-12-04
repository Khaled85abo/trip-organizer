import sharp from 'sharp';
import {
  uploadRules,
  type StoredFile,
  type UploadError,
  type UploadPurpose,
} from '@trip-organizer/shared';

/**
 * Checks and re-encodes an upload (docs/06-architecture.md#files). The type
 * comes from the bytes, never from the browser. Images are decoded and
 * written out again as WebP, which drops every metadata block (EXIF, GPS,
 * XMP, maker notes) and applies the camera's orientation first. PDFs are
 * stored as they are, after a signature check.
 */
export class UploadRefused extends Error {
  constructor(
    readonly reason: UploadError,
    readonly status: number,
  ) {
    super(reason);
  }
}

const imageFormats = new Set(['jpeg', 'png', 'webp', 'avif', 'heif', 'gif']);
/** Decompression-bomb guard: refuse anything over 60 megapixels. */
const MAX_PIXELS = 60_000_000;

export interface ProcessedUpload {
  main: { data: Buffer; contentType: string; ext: string };
  thumb?: { data: Buffer; contentType: string; ext: string };
  info: Omit<StoredFile, 'key' | 'thumbKey'>;
}

export function isPdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 5).toString('latin1') === '%PDF-';
}

/** A file name safe to show and to put in a Content-Disposition header. */
export function cleanFileName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = [...base]
    .filter((ch) => ch.charCodeAt(0) > 0x1f && ch.charCodeAt(0) !== 0x7f)
    .join('')
    .trim()
    .slice(0, 120);
  return cleaned || undefined;
}

const hex = (n: number) => n.toString(16).padStart(2, '0');

export async function processUpload(
  purpose: UploadPurpose,
  bytes: Buffer,
  originalName?: string,
): Promise<ProcessedUpload> {
  const rule = uploadRules[purpose];
  if (bytes.length > rule.maxBytes) throw new UploadRefused('TOO_LARGE', 413);
  const name = cleanFileName(originalName);

  if (isPdf(bytes)) {
    if (!rule.kinds.includes('pdf')) throw new UploadRefused('UNSUPPORTED_TYPE', 415);
    return {
      main: { data: bytes, contentType: 'application/pdf', ext: 'pdf' },
      info: { contentType: 'application/pdf', size: bytes.length, ...(name ? { name } : {}) },
    };
  }
  if (!rule.kinds.includes('image')) throw new UploadRefused('UNSUPPORTED_TYPE', 415);

  const input = () => sharp(bytes, { failOn: 'error', limitInputPixels: MAX_PIXELS });
  const meta = await input()
    .metadata()
    .catch(() => null);
  if (!meta?.format || !imageFormats.has(meta.format)) {
    throw new UploadRefused('UNSUPPORTED_TYPE', 415);
  }

  const encode = async (side: number, quality: number) =>
    input()
      .rotate()
      .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true })
      .catch(() => {
        throw new UploadRefused('UNSUPPORTED_TYPE', 415);
      });

  const main = await encode(rule.maxSide, purpose === 'document' ? 90 : 82);
  const thumb = await encode(rule.thumbSide, 72);
  const { dominant } = await sharp(thumb.data).stats();

  return {
    main: { data: main.data, contentType: 'image/webp', ext: 'webp' },
    thumb: { data: thumb.data, contentType: 'image/webp', ext: 'webp' },
    info: {
      contentType: 'image/webp',
      size: main.data.length,
      width: main.info.width,
      height: main.info.height,
      dominant: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`,
      ...(name ? { name } : {}),
    },
  };
}
