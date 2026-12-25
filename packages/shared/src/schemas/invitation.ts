import { z } from 'zod';
import { languageSchema } from './common';
import { objectIdSchema } from './ids';

/**
 * Invitations (docs/06-architecture.md#invitation-flow). Tokens are 256-bit
 * random values, sent once by email and stored only as a SHA-256 hash.
 */
export const invitationStatuses = [
  'sent',
  'accepted',
  'needs_approval',
  'revoked',
  'expired',
] as const;
export type InvitationStatus = (typeof invitationStatuses)[number];

/** `helper` is shown as "Group guide": a member who also gets help requests and shared locations. */
export const invitableRoles = ['member', 'helper', 'co_organizer'] as const;
export type InvitableRole = (typeof invitableRoles)[number];

export const MAX_INVITES_PER_CALL = 200;
export const INVITATION_TTL_DAYS = 30;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ pattern: z.regexes.html5Email }).max(254));

export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid link');

export const inviteMembersInputSchema = z.strictObject({
  tripId: objectIdSchema,
  emails: z.array(emailSchema).min(1).max(MAX_INVITES_PER_CALL),
  role: z.enum(invitableRoles).default('member'),
  locale: languageSchema.default('en'),
});
export type InviteMembersInput = z.input<typeof inviteMembersInputSchema>;

/**
 * Reads email addresses from pasted text or a CSV file: anything separated by
 * commas, semicolons, tabs, spaces or new lines. Quotes and `Name <email>`
 * forms are accepted. Returns unique, lower-cased valid addresses in order,
 * and the pieces that looked like addresses but are not valid.
 */
export function parseEmailList(text: string): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const piece = raw.replace(/^["'<(]+|[">)']+$/g, '').trim();
    if (!piece.includes('@')) continue;
    const parsed = emailSchema.safeParse(piece);
    if (!parsed.success) {
      invalid.push(piece);
      continue;
    }
    if (seen.has(parsed.data)) continue;
    seen.add(parsed.data);
    valid.push(parsed.data);
  }
  return { valid, invalid };
}

/** `maria.svensson@example.se` → `m•••@example.se`: enough to recognise, not to harvest. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}•••@${domain}`;
}
