import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

/**
 * Partner PINs are hashed with argon2id (docs/08-privacy-and-security.md#tokens-in-links-invitations-partners),
 * using Node's built-in implementation and OWASP's minimum parameters.
 */
const argon2Async = promisify(argon2);
const params = { parallelism: 1, tagLength: 32, memory: 19_456, passes: 2 } as const;

export async function hashPin(pin: string): Promise<string> {
  const nonce = randomBytes(16);
  const hash = await argon2Async('argon2id', { message: pin, nonce, ...params });
  return `argon2id$${nonce.toString('base64')}$${Buffer.from(hash).toString('base64')}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [algorithm, nonce, expected] = stored.split('$');
  if (algorithm !== 'argon2id' || !nonce || !expected) return false;
  const hash = Buffer.from(
    await argon2Async('argon2id', { message: pin, nonce: Buffer.from(nonce, 'base64'), ...params }),
  );
  const want = Buffer.from(expected, 'base64');
  return hash.length === want.length && timingSafeEqual(hash, want);
}
