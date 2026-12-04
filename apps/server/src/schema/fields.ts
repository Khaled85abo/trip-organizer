import { authenticated, clp } from './clp';

/** A pointer field. Parse stores it as `_p_<field>`. */
export const pointer = (targetClass: string, required = false) =>
  ({ type: 'Pointer', targetClass, ...(required ? { required: true } : {}) }) as const;

/** Readable by whoever the ACL names; written only by Cloud Code. */
export const readOnly = clp({ find: authenticated, count: authenticated, get: authenticated });
