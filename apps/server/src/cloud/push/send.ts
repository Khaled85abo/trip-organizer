import { createHash } from 'node:crypto';
import webpush from 'web-push';
import type { PushMessage } from '@trip-organizer/shared';
import type { CloudDeps } from '../types';
import type { VapidKeys } from './keys';

/**
 * Sending one message to one phone (docs/plans/web-push.md, section 3.2).
 *
 * A phone's address is whatever its browser's push service gave it, sent to us
 * by the browser: the server calls it only over HTTPS on the default port, only
 * on the browsers' own push services (and `PUSH_HOSTS`), never following a
 * redirect, within 5 seconds. So nobody can make the server call an address
 * inside its own network.
 */
export const BUILT_IN_PUSH_HOSTS = [
  'fcm.googleapis.com', // Chrome, Edge on Android, Opera, Samsung Internet
  'updates.push.services.mozilla.com', // Firefox
  'web.push.apple.com', // Safari, iPhone and iPad
  '.push.apple.com',
  '.notify.windows.com', // Edge on Windows
];

/** How long a push service keeps a message for a phone that is off. */
export const PUSH_TTL_SECONDS = 12 * 3600;
const PUSH_TIMEOUT_MS = 5_000;
const MAX_TITLE = 80;
const MAX_BODY = 300;

export function pushHostAllowed(endpoint: string, extra: readonly string[] = []): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return [...BUILT_IN_PUSH_HOSTS, ...extra].some((allowed) =>
    allowed.startsWith('.')
      ? host.endsWith(allowed) && host.length > allowed.length
      : host === allowed,
  );
}

/** The push service's collapse key for a tag: at most 32 URL-safe characters. */
export const topicFor = (tag: string) =>
  createHash('sha256').update(tag).digest('base64url').slice(0, 32);

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** `sent`; `gone`: the phone no longer takes messages here, forget it; `failed`: try another time. */
export type PushOutcome = 'sent' | 'gone' | 'failed';

/** A failure may say when to try again (a push service's `Retry-After`, in ms). */
export interface PushResult {
  outcome: PushOutcome;
  retryAfterMs?: number;
}

/** A `Retry-After` header (seconds or a date) in milliseconds, at most 10 minutes. */
function retryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 10 * 60_000) : undefined;
}

export async function sendPush(
  deps: Pick<CloudDeps, 'fetch' | 'logger' | 'config'>,
  keys: VapidKeys,
  target: PushTarget,
  message: PushMessage,
): Promise<PushResult> {
  if (!pushHostAllowed(target.endpoint, deps.config.PUSH_HOSTS)) return { outcome: 'gone' };
  const host = new URL(target.endpoint).hostname;
  const payload: PushMessage = {
    ...message,
    title: clip(message.title, MAX_TITLE),
    body: clip(message.body, MAX_BODY),
  };
  let request: ReturnType<typeof webpush.generateRequestDetails>;
  try {
    // Encrypted for the phone (RFC 8291, aes128gcm) and signed (VAPID).
    request = webpush.generateRequestDetails(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: keys,
        TTL: PUSH_TTL_SECONDS,
        urgency: message.urgent ? 'high' : 'normal',
        ...(message.tag ? { topic: topicFor(message.tag) } : {}),
        contentEncoding: 'aes128gcm',
      },
    );
  } catch (err) {
    // The server's own pair was checked when loaded (keys.ts), so what fails
    // here is the phone's keys: nothing will ever reach it.
    deps.logger.warn({ err: (err as Error).message, host }, 'Push subscription unusable');
    return { outcome: 'gone' };
  }
  const headers = Object.fromEntries(
    Object.entries(request.headers as Record<string, string | number>)
      .filter(([name]) => name.toLowerCase() !== 'content-length')
      .map(([name, value]) => [name, String(value)]),
  );
  try {
    const response = await deps.fetch(request.endpoint, {
      method: 'POST',
      headers,
      body: new Uint8Array(request.body as Buffer),
      redirect: 'error',
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    // An answer's body is never read: release the connection.
    await response.body?.cancel().catch(() => undefined);
    if (response.status === 404 || response.status === 410) return { outcome: 'gone' };
    if (response.ok) return { outcome: 'sent' };
    deps.logger.warn({ status: response.status, host }, 'Push refused');
    const later = retryAfter(response.headers.get('retry-after'));
    return { outcome: 'failed', ...(later ? { retryAfterMs: later } : {}) };
  } catch (err) {
    deps.logger.warn({ err: (err as Error).message, host }, 'Push failed');
    return { outcome: 'failed' };
  }
}
