import { z } from 'zod';
import { languageSchema } from './schemas/common';
import { objectIdSchema } from './schemas/ids';

/**
 * Partners: restaurants, transport, spas and others, with scoped links and no
 * account (ADR-0004, docs/02-roles-and-permissions.md#partner-scopes).
 */
export const partnerTypes = ['restaurant', 'transport', 'spa', 'hotel', 'guide', 'other'] as const;
export type PartnerType = (typeof partnerTypes)[number];

export const partnerScopes = [
  'activity:read',
  'headcount:read',
  'dietary:read',
  'choices:read',
  'names:read',
  'menu:write',
  'status:write',
  'documents:write',
  'slots:write',
  'chat',
] as const;
export type PartnerScope = (typeof partnerScopes)[number];

/** Scopes Phase 2 implements. The rest arrive with documents, slots and chat. */
export const availablePartnerScopes = [
  'activity:read',
  'headcount:read',
  'dietary:read',
  'choices:read',
  'names:read',
  'menu:write',
  'status:write',
] as const satisfies readonly PartnerScope[];
export type AvailablePartnerScope = (typeof availablePartnerScopes)[number];

export const scopePresets: Record<PartnerType, AvailablePartnerScope[]> = {
  restaurant: [
    'activity:read',
    'headcount:read',
    'dietary:read',
    'choices:read',
    'menu:write',
    'status:write',
  ],
  transport: ['activity:read', 'headcount:read', 'status:write'],
  spa: ['activity:read', 'headcount:read', 'choices:read', 'status:write'],
  hotel: ['activity:read', 'headcount:read', 'dietary:read'],
  guide: ['activity:read', 'headcount:read', 'status:write'],
  other: ['activity:read'],
};

/** Links expire 7 days after the last linked activity ends, unless set otherwise. */
export const DEFAULT_LINK_GRACE_DAYS = 7;
export const MAX_PIN_ATTEMPTS = 5;

/**
 * A new PIN: 6 to 8 digits. With 5 tries per link, guessing one is a 1-in-200 000
 * chance (docs/plans/security-review.md, S5). Links made with 4 digits still open.
 */
export const partnerPinSchema = z.string().regex(/^[0-9]{6,8}$/, 'Use 6–8 digits');

/** Q8: the PIN is off by default and required once a link may show names. */
export function pinRequired(scopes: readonly string[]): boolean {
  return scopes.includes('names:read');
}

export const contactSchema = z.strictObject({
  name: z.string().trim().max(80).optional(),
  email: z.email().max(200).optional(),
  phone: z
    .string()
    .trim()
    .max(32)
    .regex(/^[+0-9 ()\-./]*$/)
    .optional(),
});

export const savePartnerInputSchema = z.strictObject({
  tripId: objectIdSchema,
  partnerId: objectIdSchema.optional(),
  name: z.string().trim().min(1).max(120),
  type: z.enum(partnerTypes),
  contact: contactSchema.default({}),
  locale: languageSchema.default('sv'),
});
export type SavePartnerInput = z.input<typeof savePartnerInputSchema>;

export const createPartnerLinkInputSchema = z
  .strictObject({
    partnerId: objectIdSchema,
    activityIds: z.array(objectIdSchema).min(1).max(20),
    scopes: z
      .array(z.enum(availablePartnerScopes))
      .min(1)
      .refine((s) => new Set(s).size === s.length, 'Each scope once'),
    pin: partnerPinSchema.optional(),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
    organizerContact: contactSchema.default({}),
  })
  .transform((v) => ({
    ...v,
    scopes: v.scopes.includes('activity:read') ? v.scopes : ['activity:read' as const, ...v.scopes],
  }))
  .refine((v) => !pinRequired(v.scopes) || Boolean(v.pin), {
    message: 'Links that show names need a PIN',
    path: ['pin'],
  });
export type CreatePartnerLinkInput = z.input<typeof createPartnerLinkInputSchema>;

export const partnerStatusKinds = ['ready', 'on_time', 'delayed', 'arrived', 'info'] as const;
export type PartnerStatusKind = (typeof partnerStatusKinds)[number];

export const partnerTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'Invalid link');
