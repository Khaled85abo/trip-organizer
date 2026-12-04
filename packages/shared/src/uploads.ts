/**
 * Upload rules (docs/08-privacy-and-security.md#web-hardening): what may be
 * uploaded for each purpose, and how large. The server enforces them by
 * sniffing the bytes, never by trusting the declared type; the browser uses
 * them to refuse a file before sending it.
 */
export const uploadPurposes = ['photo', 'document', 'cover', 'avatar', 'chat'] as const;
export type UploadPurpose = (typeof uploadPurposes)[number];

export type UploadKind = 'image' | 'pdf';

export interface UploadRule {
  kinds: readonly UploadKind[];
  maxBytes: number;
  /** Longest side of the stored image, in pixels. Images are re-encoded (which strips EXIF and GPS). */
  maxSide: number;
  /** Longest side of the thumbnail. */
  thumbSide: number;
  /** Only organizers may upload for this purpose. */
  organizersOnly: boolean;
}

const MB = 1024 * 1024;

export const uploadRules: Record<UploadPurpose, UploadRule> = {
  photo: {
    kinds: ['image'],
    maxBytes: 25 * MB,
    maxSide: 2048,
    thumbSide: 480,
    organizersOnly: false,
  },
  // Tickets and boarding passes carry QR codes: keep them sharp.
  document: {
    kinds: ['image', 'pdf'],
    maxBytes: 15 * MB,
    maxSide: 2400,
    thumbSide: 480,
    organizersOnly: false,
  },
  cover: {
    kinds: ['image'],
    maxBytes: 25 * MB,
    maxSide: 2400,
    thumbSide: 800,
    organizersOnly: true,
  },
  avatar: {
    kinds: ['image'],
    maxBytes: 10 * MB,
    maxSide: 512,
    thumbSide: 160,
    organizersOnly: false,
  },
  chat: {
    kinds: ['image'],
    maxBytes: 15 * MB,
    maxSide: 1600,
    thumbSide: 480,
    organizersOnly: false,
  },
};

/**
 * Types a browser may offer. The server decides from the bytes. HEIC is left
 * out on purpose: iOS then converts photos to JPEG as it hands them over.
 */
export const acceptedImageTypes = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const;

export function acceptAttribute(purpose: UploadPurpose): string {
  const rule = uploadRules[purpose];
  return [
    ...(rule.kinds.includes('image') ? acceptedImageTypes : []),
    ...(rule.kinds.includes('pdf') ? ['application/pdf'] : []),
  ].join(',');
}

/**
 * A stored file, as kept on the object it belongs to (`Photo.file`,
 * `Trip.coverImage`, …). Keys locate the bytes but grant nothing: reading a
 * file needs a signed URL from the `fileUrls` Cloud function, which checks the
 * caller can read the object.
 */
export interface StoredFile {
  key: string;
  thumbKey?: string;
  contentType: string;
  size: number;
  width?: number;
  height?: number;
  /** The dominant colour of an image (`#rrggbb`), for placeholders and cover accents. */
  dominant?: string;
  /** The original file name, cleaned. Shown for documents and used for downloads. */
  name?: string;
}

/** Reasons an upload is refused, as the server reports them (`files.errors.*` in the web app). */
export const uploadErrors = ['UNSUPPORTED_TYPE', 'TOO_LARGE', 'RATE_LIMITED', 'FORBIDDEN'] as const;
export type UploadError = (typeof uploadErrors)[number];

/** Classes whose objects carry files, and the variants `fileUrls` hands out. */
export const fileVariants = ['full', 'thumb'] as const;
export type FileVariant = (typeof fileVariants)[number];
