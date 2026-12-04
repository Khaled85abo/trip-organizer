import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schemaDefinitions } from '../src/schema';
import { startTestServer, type TestServer } from './harness';

/**
 * The defined schema really is in force. If Parse refuses a class definition
 * (an invalid index, say), it logs and carries on, and the first save from
 * Cloud Code then creates the class with Parse's default, public permissions.
 * This test fails instead.
 */
let t: TestServer;

beforeAll(async () => {
  t = await startTestServer();
});
afterAll(async () => t?.close());

describe('defined schema', () => {
  it.each(schemaDefinitions.map((d) => [d.className, d] as const))(
    '%s exists with exactly its declared permissions and fields',
    async (_name, definition) => {
      const res = await t.api('GET', `/schemas/${definition.className}`, { master: true });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const { protectedFields, ...declared } = definition.classLevelPermissions;
      expect(res.body.classLevelPermissions).toMatchObject(declared);
      for (const [field, spec] of Object.entries(protectedFields)) {
        expect(res.body.classLevelPermissions.protectedFields?.[field]).toEqual(spec);
      }
      for (const [field, spec] of Object.entries(definition.fields ?? {})) {
        expect(res.body.fields[field]?.type, `${definition.className}.${field}`).toBe(spec.type);
      }
    },
  );
});
