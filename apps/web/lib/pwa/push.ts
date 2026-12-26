'use client';

import type { PushSubscriptionInput } from '@trip-organizer/shared';
import { cloud } from '@/lib/parse/cloud';
import type { ParseSession } from '@/lib/parse/ParseSessionProvider';

/**
 * Notifications on this phone (docs/plans/web-push.md, sections 2, 3.2, 3.5).
 *
 * - Turned on only from a tap (D4): the browser asks, the phone subscribes
 *   with the server's key, the server keeps it for this session.
 * - Each opening of the app saves it again (`refreshPush`), which keeps it
 *   known on the server and its time zone current for quiet hours.
 * - One account per phone (D5): the phone remembers whose subscription it is;
 *   another account signed in later never inherits it.
 * - Dropped at sign-out (`forgetPush`, and the worker's `forget`).
 *
 * The service worker runs in production builds only, so phone notifications too.
 */
export type PushState =
  /** Development: no service worker. */
  | 'production-only'
  /** iPhone or iPad in Safari's tab: only the Home Screen app takes notifications. */
  | 'install-first'
  /** This browser has no Web Push. */
  | 'unsupported'
  /** The member said no in the browser; only its settings can change that. */
  | 'blocked'
  | 'off'
  | 'on';

const OWNER = 'to_push_owner';
/** The worker's first install also keeps the guide's story: give it time on a slow line. */
const WORKER_WAIT_MS = 30_000;

const workerRuns = () => process.env.NODE_ENV === 'production';

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function owner(): string | null {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

function setOwner(userId: string | null) {
  try {
    if (userId) localStorage.setItem(OWNER, userId);
    else localStorage.removeItem(OWNER);
  } catch {
    return;
  }
}

async function registration(wait = false): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  if (!wait)
    return (await navigator.serviceWorker.getRegistration().catch(() => undefined)) ?? null;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), WORKER_WAIT_MS)),
  ]);
}

/** The server's key as the bytes `subscribe` takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}

/** What the server keeps of a subscription. */
export function subscriptionInput(subscription: PushSubscription): PushSubscriptionInput {
  const json = subscription.toJSON();
  return {
    endpoint: json.endpoint ?? subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  };
}

export async function readPushState(
  userId: string,
  install: { installed: boolean; ios: boolean },
): Promise<PushState> {
  if (!workerRuns()) return 'production-only';
  if (install.ios && !install.installed) return 'install-first';
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted' || owner() !== userId) return 'off';
  const subscription = await (await registration())?.pushManager.getSubscription();
  return subscription ? 'on' : 'off';
}

/**
 * Subscribes this phone with the server's key, reusing a subscription made
 * with the same key, and saves it for this session.
 */
async function subscribe(session: ParseSession, reg: ServiceWorkerRegistration) {
  const { publicKey } = await cloud<{ publicKey: string | null }>(
    'pushConfig',
    {},
    session.sessionToken,
  );
  if (!publicKey) throw Object.assign(new Error('PUSH_OFF'), { code: 142 });
  const key = keyBytes(publicKey);
  let subscription = await reg.pushManager.getSubscription();
  // Made with another key (the server's changed): no message would arrive.
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe().catch(() => false);
    subscription = null;
  }
  try {
    subscription ??= await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
  } catch (err) {
    // The browser would not register with its push service (push turned off in
    // it, a private window, no push service): say so rather than "something went wrong".
    if (err instanceof DOMException) throw Object.assign(new Error('PUSH_SERVICE'), { code: 142 });
    throw err;
  }
  await cloud('savePushSubscription', { ...subscriptionInput(subscription) }, session.sessionToken);
  setOwner(session.userId);
}

/**
 * From a tap only (D4). The browser's question comes first, while the tap
 * still counts: Safari forgets it after an await.
 */
export async function turnOnPush(session: ParseSession): Promise<PushState> {
  if (!workerRuns()) return 'production-only';
  if (!pushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  const reg = await registration(true);
  // Still installing: try again in a moment (not "this browser cannot").
  if (!reg) throw new Error('The app is still getting ready on this phone');
  await subscribe(session, reg);
  return 'on';
}

export async function turnOffPush(session: ParseSession): Promise<void> {
  setOwner(null);
  const subscription = await (await registration())?.pushManager.getSubscription();
  if (!subscription) return;
  await cloud(
    'deletePushSubscription',
    { endpoint: subscription.endpoint },
    session.sessionToken,
  ).catch(() => undefined);
  await subscription.unsubscribe().catch(() => false);
}

/**
 * When the app opens: this account's phone is saved again (renewed if the
 * browser dropped it); a subscription left by another account is dropped.
 */
export async function refreshPush(session: ParseSession): Promise<void> {
  if (!workerRuns() || !pushSupported() || Notification.permission !== 'granted') return;
  const reg = await registration();
  if (!reg) return;
  const subscription = await reg.pushManager.getSubscription();
  if (owner() !== session.userId) {
    await subscription?.unsubscribe().catch(() => false);
    return;
  }
  await subscribe(session, reg).catch(() => undefined);
}

/** At sign-out: nothing more reaches this phone (the server forgets it with the session). */
export async function forgetPush(): Promise<void> {
  setOwner(null);
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const subscription = await (await registration())?.pushManager.getSubscription();
  await subscription?.unsubscribe().catch(() => false);
}

export async function sendTestPush(session: ParseSession): Promise<boolean> {
  const subscription = await (await registration())?.pushManager.getSubscription();
  if (!subscription) return false;
  const { sent } = await cloud<{ sent: boolean }>(
    'testPush',
    { endpoint: subscription.endpoint },
    session.sessionToken,
  );
  return sent;
}
