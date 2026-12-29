import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveMyAccount } from './account';

/**
 * The member's own record is saved through `users/<id>`, the route the server
 * allows (the SDK's `classes/_User/<id>` is refused), and a refusal is raised.
 */
afterEach(() => vi.unstubAllGlobals());

describe('saving the member’s own record', () => {
  it('goes to users/<id> with the session, and raises a refusal', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return calls.length === 1
        ? Response.json({ updatedAt: 'now' })
        : Response.json({ code: 142, error: 'prefs.notify: Unrecognized key' }, { status: 400 });
    });
    const session = { userId: 'u1', sessionToken: 'r:t' };
    await saveMyAccount(session, { locale: 'sv' });
    expect(calls[0]!.url).toBe('http://localhost:1337/parse/users/u1');
    expect(calls[0]!.init.method).toBe('PUT');
    expect(calls[0]!.init.headers).toMatchObject({ 'X-Parse-Session-Token': 'r:t' });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ locale: 'sv' });
    await expect(saveMyAccount(session, { prefs: {} })).rejects.toMatchObject({ code: 142 });
  });
});
