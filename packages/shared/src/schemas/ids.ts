import { z } from 'zod';

/** A Parse object id. */
export const objectIdSchema = z.string().regex(/^[A-Za-z0-9]{1,32}$/, 'Invalid id');

/** An id for an item inside a config object (a course, a dish, a slot), made by the client. */
export const localIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, 'Invalid id');

/** A short random id for config items. */
export function newLocalId(): string {
  return globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 10);
}
