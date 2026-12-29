import { describe, expect, it } from 'vitest';
import { retriesFor } from './retries';

/** Parse Server's memory of a member's roles (its `cacheTTL`), in seconds. */
const ROLES_REMEMBERED = 5;
/** When the last try comes, in seconds: TanStack waits 1, 2, 4 … before each. */
const lastTry = (error: unknown) => 2 ** retriesFor(error) - 1;

describe('retriesFor', () => {
  it('asks for a trip until the server knows that the member joined it', () => {
    expect(lastTry({ code: 101, message: 'Not a member' })).toBeGreaterThan(ROLES_REMEMBERED);
  });

  it('does not ask again with a session that is over', () => {
    expect(retriesFor({ code: 209, message: 'Invalid session token' })).toBe(0);
  });

  it('keeps trying while there is no connection, and gives other failures two more tries', () => {
    expect(retriesFor(new TypeError('Failed to fetch'))).toBe(6);
    expect(retriesFor({ code: 141, message: 'It went wrong' })).toBe(2);
    expect(retriesFor(undefined)).toBe(2);
  });
});
