import webpush from 'web-push';
import { master } from '../context';
import type { CloudDeps, ParseSdk } from '../types';

/** The server's VAPID identity (RFC 8292): push services check it on every message. */
export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const loaded = new WeakMap<CloudDeps['config'], Promise<VapidKeys | null>>();

/**
 * The key pair: from the environment; else, outside production, the pair kept
 * in `ServerKey` (made once, so phones keep working across restarts, and the
 * worker signs with the same one); else none, and no push is sent.
 */
export function vapidKeys(Parse: ParseSdk, deps: CloudDeps): Promise<VapidKeys | null> {
  let keys = loaded.get(deps.config);
  if (!keys) {
    keys = loadKeys(Parse, deps).catch((err: unknown) => {
      loaded.delete(deps.config);
      throw err;
    });
    loaded.set(deps.config, keys);
  }
  return keys;
}

/**
 * Whether web-push accepts the pair and subject. A pair it refused would make
 * every message fail as if the phone's own keys were wrong, and each phone be
 * forgotten (send.ts): better no push at all, said once in the log.
 */
function usable(keys: VapidKeys, deps: CloudDeps): VapidKeys | null {
  try {
    webpush.getVapidHeaders(
      'https://fcm.googleapis.com',
      keys.subject,
      keys.publicKey,
      keys.privateKey,
      'aes128gcm',
    );
    return keys;
  } catch (err) {
    deps.logger.error({ err: (err as Error).message }, 'The VAPID key pair is not usable: no push');
    return null;
  }
}

async function loadKeys(Parse: ParseSdk, deps: CloudDeps): Promise<VapidKeys | null> {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, NODE_ENV } = deps.config;
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY)
    return usable(
      { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY, subject: VAPID_SUBJECT },
      deps,
    );
  if (NODE_ENV === 'production') return null;

  const kept = () => new Parse.Query('ServerKey').equalTo('name', 'vapid').first(master);
  const asKeys = (row: { get(key: string): unknown }): VapidKeys => ({
    publicKey: row.get('publicKey') as string,
    privateKey: row.get('privateKey') as string,
    subject: VAPID_SUBJECT,
  });
  const existing = await kept();
  if (existing) return usable(asKeys(existing), deps);

  const pair = webpush.generateVAPIDKeys();
  const row = new Parse.Object('ServerKey');
  row.set({ name: 'vapid', ...pair });
  row.setACL(new Parse.ACL());
  try {
    await row.save(null, master);
  } catch (err) {
    // The server and the worker started together: the unique name keeps the first pair.
    const theirs = await kept();
    if (theirs) return asKeys(theirs);
    throw err;
  }
  deps.logger.info('Made a development key pair for phone notifications');
  return { ...pair, subject: VAPID_SUBJECT };
}
