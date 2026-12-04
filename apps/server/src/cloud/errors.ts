import Parse from 'parse/node';
import type { z } from 'zod';

export const forbidden = (message = 'Not allowed.') =>
  new Parse.Error(Parse.Error.OPERATION_FORBIDDEN, message);

export const invalid = (message: string) => new Parse.Error(Parse.Error.VALIDATION_ERROR, message);

/** Parses input with a zod schema, turning failures into a Parse validation error. */
export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw invalid(
      issue ? `${issue.path.join('.') || 'input'}: ${issue.message}` : 'Invalid input.',
    );
  }
  return result.data;
}

/** Throws if a non-master write touches keys outside `allowed`. */
export function assertOnlyKeys(dirty: string[], allowed: readonly string[], what: string): void {
  const extra = dirty.filter((k) => !allowed.includes(k));
  if (extra.length) throw forbidden(`${what}: you cannot change ${extra.join(', ')}.`);
}
