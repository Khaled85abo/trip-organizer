/**
 * Upload rules (docs/08-privacy-and-security.md#web-hardening): what may be
 * uploaded for each purpose, and how large. The server enforces them by
 * sniffing the bytes, never by trusting the declared type; the browser uses
 * them to refuse a file before sending it.
 */
export const uploadPurposes = [
  'photo',
  'video',
  'document',
  'cover',
  'avatar',
  'chat',
  'voice',
  'scene',
] as const;
export type UploadPurpose = (typeof uploadPurposes)[number];

export type UploadKind = 'image' | 'pdf' | 'video' | 'audio';

export interface UploadRule {
  kinds: readonly UploadKind[];
  maxBytes: number;
  /** Longest side of the stored image, in pixels. Images are re-encoded (which strips EXIF and GPS). */
  maxSide: number;
  /** Longest side of the thumbnail. */
  thumbSide: number;
  /** Only organizers may upload for this purpose. */
  organizersOnly: boolean;
  /** Keep a full-quality original for download (photos and videos: memories for decades). */
  keepOriginal?: boolean;
}

const MB = 1024 * 1024;

export const uploadRules: Record<UploadPurpose, UploadRule> = {
  photo: {
    kinds: ['image'],
    maxBytes: 25 * MB,
    maxSide: 2048,
    thumbSide: 480,
    organizersOnly: false,
    keepOriginal: true,
  },
  // Phones film in 4K: a few minutes is hundreds of megabytes. The server can
  // lower the limit (VIDEO_MAX_MB) and caps the length (VIDEO_MAX_MINUTES).
  video: {
    kinds: ['video'],
    maxBytes: 2048 * MB,
    maxSide: 1920,
    thumbSide: 480,
    organizersOnly: false,
    keepOriginal: true,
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
  // Two minutes of speech (docs/plans/in-good-company.md, section 6), as the
  // phone records it. The server measures it and writes it again as AAC.
  voice: {
    kinds: ['audio'],
    maxBytes: 10 * MB,
    maxSide: 0,
    thumbSide: 0,
    organizersOnly: false,
  },
  // A painted weather scene of a city (docs/plans/weather-scenes.md#5-art):
  // tall, 1290 × 2796 for phones (wide 2880 × 1620 for desktop later), kept
  // at full size. Scene sets are shared between trips, so their files are
  // stored outside any one trip (`scenes/…`).
  scene: {
    kinds: ['image'],
    maxBytes: 30 * MB,
    maxSide: 2880,
    thumbSide: 480,
    organizersOnly: true,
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

/** What browsers record speech as: MP4 (iPhone, newer Chrome) or WebM. */
export const acceptedAudioTypes = ['audio/mp4', 'audio/webm'] as const;

/** Video containers phones and cameras write: MP4 and QuickTime (iPhone), WebM (Android, browsers). */
export const acceptedVideoTypes = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
  'video/3gpp',
] as const;

export function acceptAttribute(purpose: UploadPurpose): string {
  const rule = uploadRules[purpose];
  return [
    ...(rule.kinds.includes('image') ? acceptedImageTypes : []),
    ...(rule.kinds.includes('video') ? acceptedVideoTypes : []),
    ...(rule.kinds.includes('pdf') ? ['application/pdf'] : []),
    ...(rule.kinds.includes('audio') ? acceptedAudioTypes : []),
  ].join(',');
}

/** The upload purpose for a picked file on the photo wall: videos go to `video`. */
export function mediaPurposeOf(file: { type?: string; name?: string }): 'photo' | 'video' {
  if (file.type?.startsWith('video/')) return 'video';
  if (!file.type && /\.(mp4|mov|m4v|webm|3gp)$/i.test(file.name ?? '')) return 'video';
  return 'photo';
}

/**
 * A stored file, as kept on the object it belongs to (`Photo.file`,
 * `Trip.coverImage`, …). Only the server reads these fields: they are
 * protected from clients, who read the `FileInfo` copy beside them
 * (`Photo.fileInfo`, `Trip.coverInfo`, …) and get the bytes through a signed
 * URL from the `fileUrls` Cloud function, which checks they can read the object.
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
  /**
   * The full-quality copy kept for download (photos: a full-resolution JPEG;
   * videos: the original stream, remuxed). Metadata such as GPS is removed.
   */
  originalKey?: string;
  originalSize?: number;
  originalType?: string;
  /** SHA-256 of the original's bytes, hex: checked by the worker over the years. */
  sha256?: string;
  /** When the photo was taken or the video filmed, from the camera, before metadata was removed. */
  takenAt?: string;
  /** Videos and voice messages: length in seconds. */
  durationSec?: number;
  /** Voice messages: their shape, bars from 0 to 100 (`shapeOf`). */
  peaks?: number[];
  /** Videos: a copy every browser plays (H.264), when the original is not one. */
  playKey?: string;
  /** Videos: the original must be converted before every browser can play it. */
  needsTranscode?: boolean;
  /** Which named place the file fills on an object with several (a scene set's plate). */
  slot?: string;
}

/** The parts of a stored file that say where its bytes are: never sent to clients. */
export const storageOnlyFields = ['key', 'thumbKey', 'originalKey', 'playKey', 'sha256'] as const;

/** What clients read of a stored file: what it is, not where it is stored. */
export type FileInfo = Omit<StoredFile, (typeof storageOnlyFields)[number]>;

export function fileInfoOf(file: StoredFile): FileInfo {
  const info: Record<string, unknown> = { ...file };
  for (const field of storageOnlyFields) delete info[field];
  return info as FileInfo;
}

/** Reasons an upload is refused, as the server reports them (`files.errors.*` in the web app). */
export const uploadErrors = [
  'UNSUPPORTED_TYPE',
  'TOO_LARGE',
  'TOO_LONG',
  'RATE_LIMITED',
  'FORBIDDEN',
  'VIDEO_UNAVAILABLE',
  'VOICE_UNAVAILABLE',
] as const;
export type UploadError = (typeof uploadErrors)[number];

/** Classes whose objects carry files, and the variants `fileUrls` hands out. */
/**
 * `full`: the display copy; `thumb`: the small one (a video's poster);
 * `original`: the full-quality copy for download; `play`: what a video player loads.
 */
export const fileVariants = ['full', 'thumb', 'original', 'play'] as const;
export type FileVariant = (typeof fileVariants)[number];
