import { createHmac, randomBytes } from 'node:crypto';
import { hashToken } from '../context';
import type { CloudDeps } from '../types';

/**
 * Tokens that can be told again (docs/plans/people-at-home.md, section 6): the
 * member copies a link a second time, and every email carries its own way out.
 * The row keeps a random seed and the token's hash; the token itself comes from
 * the seed and the server's secret, so the database alone opens nothing.
 */
type Kind = 'link' | 'mail';

const tokenFrom = (deps: CloudDeps, kind: Kind, seed: string) =>
  createHmac('sha256', deps.config.PARSE_MASTER_KEY)
    .update(`at-home:${kind}:${seed}`)
    .digest('base64url');

export function newSeed(deps: CloudDeps, kind: Kind) {
  const seed = randomBytes(32).toString('base64url');
  return { seed, tokenHash: hashToken(tokenFrom(deps, kind, seed)) };
}

/** The row's token; null when the server's secret is another one than it was made with. */
export function tokenOf(
  deps: CloudDeps,
  kind: Kind,
  row: { get(key: string): unknown },
): string | null {
  const token = tokenFrom(deps, kind, row.get('seed') as string);
  return hashToken(token) === row.get('tokenHash') ? token : null;
}
