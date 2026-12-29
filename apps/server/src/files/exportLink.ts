import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The links behind "Download all" (docs/04-features.md#photos-and-videos) and
 * the receipts' file for finance (docs/plans/in-good-company.md, section 7): a
 * path on the server, signed for one kind of file, one member and one trip,
 * valid for ten minutes. The download itself checks the membership again when
 * it starts.
 */
export type ExportKind = 'trip-media' | 'receipts';

const LIFETIME_SECONDS = 10 * 60;

function signature(secret: string, kind: ExportKind, tripId: string, userId: string, exp: number) {
  return createHmac('sha256', secret)
    .update(`${kind}\n${tripId}\n${userId}\n${exp}`)
    .digest('base64url');
}

export function exportPath(
  secret: string,
  kind: ExportKind,
  tripId: string,
  userId: string,
  now = Date.now(),
) {
  const exp = Math.floor(now / 1000) + LIFETIME_SECONDS;
  const params = new URLSearchParams({
    u: userId,
    exp: String(exp),
    sig: signature(secret, kind, tripId, userId, exp),
  });
  return `/exports/${kind}/${tripId}?${params}`;
}

/** The user the link was made for, or why it is refused. */
export function verifyExport(
  secret: string,
  kind: ExportKind,
  tripId: string,
  query: { u?: unknown; exp?: unknown; sig?: unknown },
  now = Date.now(),
): { userId: string } | 'EXPIRED' | 'BAD_SIGNATURE' {
  const userId = typeof query.u === 'string' ? query.u : '';
  const exp = Number(query.exp);
  const sig = typeof query.sig === 'string' ? query.sig : '';
  if (!/^[A-Za-z0-9]{1,32}$/.test(userId) || !Number.isInteger(exp) || !sig) return 'BAD_SIGNATURE';
  const expected = Buffer.from(signature(secret, kind, tripId, userId, exp));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return 'BAD_SIGNATURE';
  if (exp * 1000 < now) return 'EXPIRED';
  return { userId };
}
