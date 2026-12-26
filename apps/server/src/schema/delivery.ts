import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Sending notifications in the background (docs/plans/web-push.md, section 8).
 * Master key only.
 *
 * `Delivery` (D14): what one in-app notification still has to send: an email
 * now, an item for a digest, a push to some phones. The worker claims due
 * rows with a lease (several workers never send one twice), safety first,
 * and retries a failed send twice. MongoDB deletes them a week on.
 *
 * `EmailDigest` (D11): emails that can wait, gathered per member, trip and
 * kind until `sendAfter`. One open digest per member, trip and kind
 * (`openKey`, unset once sent); kept 30 days for the "every 3 hours" rule.
 */
export const deliverySchema: SchemaModule = {
  definitions: [
    {
      className: 'Delivery',
      fields: {
        notification: pointer('Notification'),
        user: pointer('_User', true),
        trip: pointer('Trip'),
        /** 0 safety and help, 1 urgent, 2 the rest: claimed in that order. */
        priority: { type: 'Number', required: true },
        /** An email to send now: `{ to, kind, locale, themeId?, link, params }`. */
        email: { type: 'Object' },
        /** An item for a digest: `{ kind, locale, text, detail?, link }`. */
        digest: { type: 'Object' },
        /** A push: `{ message, phones }` (PushSubscription ids still to reach). */
        push: { type: 'Object' },
        status: { type: 'String', required: true },
        attempts: { type: 'Number', required: true },
        sendAfter: { type: 'Date', required: true },
        leaseUntil: { type: 'Date' },
        claim: { type: 'String' },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: { status_due: { status: 1, priority: 1, sendAfter: 1 } },
      classLevelPermissions: clp({}),
    },
    {
      className: 'EmailDigest',
      fields: {
        user: pointer('_User', true),
        trip: pointer('Trip', true),
        kind: { type: 'String', required: true },
        locale: { type: 'String', required: true },
        to: { type: 'String', required: true },
        /** `[{ text, detail?, link, at }]`, at most DIGEST_MAX_ITEMS. */
        items: { type: 'Array', required: true },
        status: { type: 'String', required: true },
        /** `user:trip:kind` while open: one open digest each. */
        openKey: { type: 'String' },
        firstAt: { type: 'Date', required: true },
        sendAfter: { type: 'Date', required: true },
        sentAt: { type: 'Date' },
        leaseUntil: { type: 'Date' },
        attempts: { type: 'Number', required: true },
        purgeAt: { type: 'Date', required: true },
      },
      indexes: {
        status_due: { status: 1, sendAfter: 1 },
        user_trip_kind: { _p_user: 1, _p_trip: 1, kind: 1 },
      },
      classLevelPermissions: clp({}),
    },
  ],
  readable: [],
  live: [],
  unique: [
    { collection: 'EmailDigest', keys: { openKey: 1 }, name: 'unique_open', partialOn: 'openKey' },
  ],
  ttl: [
    { collection: 'Delivery', field: 'purgeAt', name: 'ttl_purgeAt' },
    { collection: 'EmailDigest', field: 'purgeAt', name: 'ttl_purgeAt' },
  ],
};
