/**
 * The seeds write with the master key and delete what earlier runs made: they
 * run against this machine only. NODE_ENV alone did not stop a shell with
 * production's PARSE_SERVER_URL and master key (docs/plans/security-review-2.md,
 * S58). A shared development server can be named in SEED_ALLOW_HOST.
 */
export function assertLocalServer(url: string) {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const local =
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === 'host.docker.internal';
  if (!local && host !== (process.env.SEED_ALLOW_HOST ?? '').toLowerCase()) {
    throw new Error(
      `The seeds run against this machine only, not ${host}. To seed a shared development server on purpose, set SEED_ALLOW_HOST=${host}.`,
    );
  }
  if (process.env.NODE_ENV === 'production') throw new Error('The seeds are for development only.');
}
