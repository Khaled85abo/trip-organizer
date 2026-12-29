import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Web Push (docs/06-architecture.md#notifications, docs/plans/web-push.md).
 * Master key only: no client reads or writes either class; Cloud functions do.
 *
 * `PushSubscription`: one phone (or browser) that turned notifications on, with
 * the address its push service gave it and the keys to encrypt for it. It
 * belongs to the session that turned it on (`session`: the `_Session`'s id) and
 * ends with it; one address belongs to one account (unique `endpoint`).
 * MongoDB deletes it 60 days after the app was last opened on it (`purgeAt`).
 *
 * `ServerKey`: the VAPID key pair development makes once when none is
 * configured, so phones keep working across restarts. Production takes its
 * pair from the environment.
 */
export const pushSchema: SchemaModule = {
  definitions: [
    {
      className: 'PushSubscription',
      fields: {
        user: pointer('_User', true),
        session: { type: 'String', required: true },
        endpoint: { type: 'String', required: true },
        p256dh: { type: 'String', required: true },
        auth: { type: 'String', required: true },
        /** The phone's time zone, for quiet hours by its clock (D3). */
        timeZone: { type: 'String', required: true },
        lastSeenAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { user_1: { _p_user: 1 }, session_1: { session: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      className: 'ServerKey',
      fields: {
        name: { type: 'String', required: true },
        publicKey: { type: 'String', required: true },
        privateKey: { type: 'String', required: true },
      },
      classLevelPermissions: clp({}),
    },
  ],
  readable: [],
  live: [],
  unique: [
    { collection: 'PushSubscription', keys: { endpoint: 1 }, name: 'unique_endpoint' },
    { collection: 'ServerKey', keys: { name: 1 }, name: 'unique_name' },
  ],
  ttl: [{ collection: 'PushSubscription', field: 'purgeAt', name: 'ttl_purgeAt' }],
};
