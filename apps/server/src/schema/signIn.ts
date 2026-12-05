import { clp } from './clp';
import type { SchemaModule } from './modules';

/**
 * Sign-in codes (docs/06-architecture.md#authentication). Master only: the
 * codes are reached through `requestSignInCode` and `signInWithCode`. The
 * address and the code are kept as keyed hashes, never in plain text, and
 * MongoDB drops each record at `purgeAt` (a day after it was sent), when it no
 * longer counts towards the per-address limits.
 */
export const signInSchema: SchemaModule = {
  definitions: [
    {
      className: 'SignInCode',
      fields: {
        emailHash: { type: 'String', required: true },
        codeHash: { type: 'String', required: true },
        expiresAt: { type: 'Date', required: true },
        purgeAt: { type: 'Date', required: true },
        attempts: { type: 'Number', defaultValue: 0 },
      },
      indexes: { emailHash: { emailHash: 1 } },
      classLevelPermissions: clp({}),
    },
  ],
  ttl: [{ collection: 'SignInCode', field: 'purgeAt', name: 'ttl_purgeAt' }],
};
