import { adminSchema } from './admin';
import { atHomeSchema } from './atHome';
import type { Clp } from './clp';
import { communicationSchema } from './communication';
import { companionsSchema } from './companions';
import { companySchema } from './company';
import { dayOfSchema } from './dayOf';
import { deliverySchema } from './delivery';
import { earlierSchema } from './earlier';
import { filesSchema } from './files';
import { mediaSchema } from './media';
import { playfulSchema } from './playful';
import { preparedSchema } from './prepared';
import { pushSchema } from './push';
import { quietHelpersSchema } from './quietHelpers';
import { scenesSchema } from './scenes';
import { sharedMomentsSchema } from './sharedMoments';
import { signInSchema } from './signIn';

/**
 * One class in Parse's defined schema. Index keys must be schema field names
 * (`_p_<pointer>` for pointers); Parse refuses the whole class otherwise, and
 * a class Cloud Code then creates on first save gets open permissions. The
 * schema test in test/schema.test.ts guards against exactly that.
 */
export interface ClassDefinition {
  className: string;
  fields?: Record<string, Record<string, unknown>>;
  indexes?: Record<string, Record<string, 1 | -1>>;
  classLevelPermissions: Clp;
}

/** A unique (optionally partial) compound index, created after migration. */
export interface UniqueIndex {
  collection: string;
  keys: Record<string, 1>;
  name: string;
  /** Only documents where this field exists are covered. */
  partialOn?: string;
}

/** MongoDB deletes each document once the Date in `field` has passed. */
export interface TtlIndex {
  collection: string;
  field: string;
  name: string;
}

/**
 * The classes of one feature area. Phase 3 areas keep their classes in their
 * own file so they can grow independently; `index.ts` merges them.
 */
export interface SchemaModule {
  definitions: ClassDefinition[];
  /** Classes clients may query through REST (the route allow-list). */
  readable?: string[];
  /** Classes LiveQuery serves. */
  live?: string[];
  unique?: UniqueIndex[];
  ttl?: TtlIndex[];
}

export const schemaModules: SchemaModule[] = [
  filesSchema,
  mediaSchema,
  communicationSchema,
  dayOfSchema,
  pushSchema,
  signInSchema,
  scenesSchema,
  adminSchema,
  companionsSchema,
  quietHelpersSchema,
  sharedMomentsSchema,
  preparedSchema,
  earlierSchema,
  companySchema,
  playfulSchema,
  atHomeSchema,
  deliverySchema,
];
