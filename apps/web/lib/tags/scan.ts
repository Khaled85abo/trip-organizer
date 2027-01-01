import { TAG_HASH_LENGTH, tagTokenOf } from '@trip-organizer/shared';

/**
 * Reads QR codes from the camera's picture: with the browser's own reader
 * where there is one, otherwise with a small one of ours (iPhones, Firefox).
 * Pictures stay in the page: nothing is kept or sent.
 */
export type CodeReader = (video: HTMLVideoElement) => Promise<string[]>;

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
interface DetectorClass {
  new (options: { formats: string[] }): Detector;
  getSupportedFormats(): Promise<string[]>;
}

/** The longer side of the picture our own reader looks at: enough for a badge at arm's length. */
const SIDE = 720;

export async function codeReader(): Promise<CodeReader> {
  const Native = (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native) {
    const formats = await Native.getSupportedFormats().catch((): string[] => []);
    if (formats.includes('qr_code')) {
      const detector = new Native({ formats: ['qr_code'] });
      return async (video) => (await detector.detect(video)).map((c) => c.rawValue);
    }
  }
  const { default: read } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const { videoWidth: w, videoHeight: h } = video;
    if (!context || !w || !h) return [];
    const scale = Math.min(1, SIDE / Math.max(w, h));
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const found = read(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
    return found?.data ? [found.data] : [];
  };
}

/** Whose code it is, from the hashes the phone keeps: works without signal. */
export async function memberOfCode(
  scanned: string,
  codes: Record<string, string>,
): Promise<string | null> {
  const token = tagTokenOf(scanned);
  if (!token) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return codes[hash.slice(0, TAG_HASH_LENGTH)] ?? null;
}
