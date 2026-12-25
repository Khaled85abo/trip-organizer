import { clp } from './clp';
import { pointer } from './fields';
import type { SchemaModule } from './modules';

/**
 * Who may start trips (docs/plans/security-review.md, S11): the organizers an
 * administrator (ADMIN_EMAILS) lists, by email address. Master only: read and
 * changed through the admin Cloud functions, which audit every change.
 */
export const adminSchema: SchemaModule = {
  definitions: [
    {
      className: 'Organizer',
      fields: {
        /** Lower case, as accounts store it. */
        email: { type: 'String', required: true },
        addedBy: pointer('_User'),
      },
      classLevelPermissions: clp({}),
    },
  ],
  unique: [{ collection: 'Organizer', keys: { email: 1 }, name: 'unique_email' }],
};
