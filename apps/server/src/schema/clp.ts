/**
 * Class-Level Permission building blocks (docs/07-data-model.md#design-rules).
 * Every class denies public access. `{}` means "master key only".
 */
export const nobody = {} as const;
export const authenticated = { requiresAuthentication: true } as const;

export interface Clp {
  find: Record<string, unknown>;
  count: Record<string, unknown>;
  get: Record<string, unknown>;
  create: Record<string, unknown>;
  update: Record<string, unknown>;
  delete: Record<string, unknown>;
  addField: Record<string, unknown>;
  protectedFields: Record<string, string[]>;
}

export function clp(overrides: Partial<Clp>): Clp {
  return {
    find: nobody,
    count: nobody,
    get: nobody,
    create: nobody,
    update: nobody,
    delete: nobody,
    addField: nobody,
    protectedFields: {},
    ...overrides,
  };
}
