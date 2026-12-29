'use client';

import { uploadRules, type StoredFile, type UploadPurpose } from '@trip-organizer/shared';
import { publicEnv } from '@/lib/env';
import { refuseInPreview } from '@/lib/preview/preview';

/**
 * Sends a file to the server's upload endpoint (docs/06-architecture.md#files).
 * The server checks the bytes, re-encodes images (which strips EXIF and GPS)
 * and keeps the file until a Cloud function claims it with the returned
 * `uploadId`. XMLHttpRequest rather than fetch, for upload progress.
 */
export type UploadFailureReason =
  | 'UNSUPPORTED_TYPE'
  | 'TOO_LARGE'
  | 'TOO_LONG'
  | 'VIDEO_UNAVAILABLE'
  | 'VOICE_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'FORBIDDEN'
  | 'NETWORK'
  /** Nothing is sent from a preview (lib/preview). */
  | 'PREVIEW'
  | 'GENERIC';

export class UploadFailure extends Error {
  constructor(
    readonly reason: UploadFailureReason,
    /** For TOO_LARGE: the limit in MB. */
    readonly limitMb?: number,
  ) {
    super(reason);
  }
}

export interface UploadResult {
  uploadId: string;
  file: Omit<StoredFile, 'key' | 'thumbKey'>;
}

export function uploadEndpoint(): string {
  return `${new URL(publicEnv.parseServerUrl).origin}/uploads`;
}

const limitMb = (purpose: UploadPurpose) => Math.round(uploadRules[purpose].maxBytes / 1024 / 1024);

/** Refuses a file the server would refuse anyway, before sending megabytes over a phone connection. */
export function precheck(file: Blob, purpose: UploadPurpose): UploadFailure | null {
  const rule = uploadRules[purpose];
  if (file.size > rule.maxBytes) return new UploadFailure('TOO_LARGE', limitMb(purpose));
  const type = file.type;
  const image = type.startsWith('image/');
  const video = type.startsWith('video/');
  const audio = type.startsWith('audio/');
  const pdf = type === 'application/pdf';
  if (
    type &&
    !(
      (image && rule.kinds.includes('image')) ||
      (video && rule.kinds.includes('video')) ||
      (audio && rule.kinds.includes('audio')) ||
      (pdf && rule.kinds.includes('pdf'))
    )
  ) {
    return new UploadFailure('UNSUPPORTED_TYPE');
  }
  return null;
}

export function uploadFile(
  file: Blob & { name?: string },
  options: {
    tripId: string;
    purpose: UploadPurpose;
    sessionToken: string;
    onProgress?: (fraction: number) => void;
    signal?: AbortSignal;
  },
): Promise<UploadResult> {
  const early = precheck(file, options.purpose);
  if (early) return Promise.reject(early);
  try {
    refuseInPreview();
  } catch {
    return Promise.reject(new UploadFailure('PREVIEW'));
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = new URL(uploadEndpoint());
    url.searchParams.set('tripId', options.tripId);
    url.searchParams.set('purpose', options.purpose);
    xhr.open('POST', url.toString());
    xhr.setRequestHeader('X-Parse-Application-Id', publicEnv.parseAppId);
    xhr.setRequestHeader('X-Parse-Session-Token', options.sessionToken);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(event.loaded / event.total);
    };
    xhr.onerror = () => reject(new UploadFailure('NETWORK'));
    xhr.onabort = () => reject(new UploadFailure('NETWORK'));
    xhr.onload = () => {
      const body = (xhr.response ?? {}) as Partial<UploadResult> & { error?: string };
      if (xhr.status === 201 && body.uploadId && body.file) {
        resolve({ uploadId: body.uploadId, file: body.file });
        return;
      }
      const reason = body.error as UploadFailureReason | undefined;
      if (reason === 'TOO_LARGE') reject(new UploadFailure('TOO_LARGE', limitMb(options.purpose)));
      else if (
        reason &&
        [
          'UNSUPPORTED_TYPE',
          'TOO_LONG',
          'VIDEO_UNAVAILABLE',
          'VOICE_UNAVAILABLE',
          'RATE_LIMITED',
          'FORBIDDEN',
        ].includes(reason)
      )
        reject(new UploadFailure(reason));
      else reject(new UploadFailure('GENERIC'));
    };
    options.signal?.addEventListener('abort', () => xhr.abort());
    const form = new FormData();
    form.append('file', file, file.name ?? 'upload');
    xhr.send(form);
  });
}
