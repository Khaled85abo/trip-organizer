import { z } from 'zod';
import { allergySeverities, eu14Allergens, intoleranceSeverities } from '../allergens';

/**
 * The reusable travel profile (docs/07-data-model.md#travelprofile). Members
 * keep one; organizers only ever see a per-trip snapshot, and only while the
 * member's consent for that trip is active.
 */
export const dietTypes = [
  'none',
  'vegetarian',
  'vegan',
  'pescetarian',
  'halal',
  'kosher',
  'other',
] as const;
export type DietType = (typeof dietTypes)[number];

export const alcoholPreferences = ['yes', 'no', 'no_preference'] as const;
export type AlcoholPreference = (typeof alcoholPreferences)[number];

const shortText = z.string().trim().max(200);
const phoneSchema = z
  .string()
  .trim()
  .max(32)
  .regex(/^[+0-9 ()\-./]*$/, 'Use digits, spaces and + ( ) - only');

export const allergyEntrySchema = z.strictObject({
  code: z.enum(eu14Allergens),
  severity: z.enum(allergySeverities),
  adrenalinePen: z.boolean().optional(),
  note: shortText.optional(),
});
export type AllergyEntry = z.infer<typeof allergyEntrySchema>;

export const intoleranceEntrySchema = z
  .strictObject({
    code: z.enum(eu14Allergens).optional(),
    label: z.string().trim().min(1).max(80).optional(),
    severity: z.enum(intoleranceSeverities),
  })
  .refine((v) => v.code || v.label, { message: 'Name the intolerance', path: ['label'] });
export type IntoleranceEntry = z.infer<typeof intoleranceEntrySchema>;

export const accessibilitySchema = z.strictObject({
  wheelchair: z.boolean().optional(),
  reducedMobility: z.boolean().optional(),
  hearing: z.boolean().optional(),
  vision: z.boolean().optional(),
  motionSickness: z.boolean().optional(),
  /** Needs a toilet close at hand, often. */
  restrooms: z.boolean().optional(),
  /** Needs to sit down and rest regularly. */
  restBreaks: z.boolean().optional(),
  /** Carries medication that must be kept cold. */
  coldMedication: z.boolean().optional(),
  /** Uses a medical device that needs power. */
  medicalDevice: z.boolean().optional(),
  note: shortText.optional(),
});
export type Accessibility = z.infer<typeof accessibilitySchema>;

export const emergencyContactSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  phone: phoneSchema.min(3),
  relation: z.string().trim().max(40).optional(),
});
export type EmergencyContact = z.infer<typeof emergencyContactSchema>;

/** The fields a member edits. `owner` and the ACL are set by the server. */
export const travelProfileSchema = z.strictObject({
  dietType: z.enum(dietTypes).default('none'),
  dietNote: shortText.optional(),
  allergies: z
    .array(allergyEntrySchema)
    .max(14)
    .refine((list) => new Set(list.map((a) => a.code)).size === list.length, {
      message: 'Each allergen once',
    })
    .default([]),
  intolerances: z.array(intoleranceEntrySchema).max(20).default([]),
  alcohol: z.enum(alcoholPreferences).default('no_preference'),
  accessibility: accessibilitySchema.default({}),
  emergencyContact: emergencyContactSchema.optional(),
  phone: phoneSchema.optional(),
});
export type TravelProfile = z.infer<typeof travelProfileSchema>;
export type TravelProfileInput = z.input<typeof travelProfileSchema>;

/** Profile fields copied into a trip snapshot. Phone stays out: contact sharing is separate. */
export const snapshotFields = [
  'dietType',
  'dietNote',
  'allergies',
  'intolerances',
  'alcohol',
  'accessibility',
] as const;
export type ProfileSnapshot = Pick<TravelProfile, (typeof snapshotFields)[number]>;

export function toSnapshot(profile: Partial<TravelProfile>): ProfileSnapshot {
  const parsed = travelProfileSchema.parse({ ...profile, emergencyContact: undefined });
  return {
    dietType: parsed.dietType,
    ...(parsed.dietNote ? { dietNote: parsed.dietNote } : {}),
    allergies: parsed.allergies,
    intolerances: parsed.intolerances,
    alcohol: parsed.alcohol,
    accessibility: parsed.accessibility,
  };
}

/** Whether a profile says anything a kitchen or organizer needs to act on. */
export function hasNeeds(profile: Partial<ProfileSnapshot> | null | undefined): boolean {
  if (!profile) return false;
  const a = profile.accessibility ?? {};
  return Boolean(
    (profile.dietType && profile.dietType !== 'none') ||
    profile.dietNote ||
    profile.allergies?.length ||
    profile.intolerances?.length ||
    profile.alcohol === 'no' ||
    a.wheelchair ||
    a.reducedMobility ||
    a.hearing ||
    a.vision ||
    a.motionSickness ||
    a.restrooms ||
    a.restBreaks ||
    a.coldMedication ||
    a.medicalDevice ||
    a.note,
  );
}

/**
 * Consent for one trip (docs/08-privacy-and-security.md#consent). The version
 * changes whenever the consent text changes, so old consent can be re-asked.
 */
export const CONSENT_VERSION = 1;

export const consentInputSchema = z.strictObject({
  tripId: z.string().regex(/^[A-Za-z0-9]{1,32}$/),
  organizers: z.boolean(),
  partners: z.boolean(),
  partnerNames: z.boolean(),
  shareEmergencyContact: z.boolean().default(true),
});
export type ConsentInput = z.input<typeof consentInputSchema>;

export interface TripConsent {
  organizers: boolean;
  partners: boolean;
  partnerNames: boolean;
  shareEmergencyContact: boolean;
  version: number;
  givenAt: string;
  withdrawnAt?: string;
}

/** Partners only see what organizers see, and names only with partner consent. */
export function normalizeConsent(input: {
  organizers: boolean;
  partners: boolean;
  partnerNames: boolean;
}) {
  const partners = input.organizers && input.partners;
  return {
    organizers: input.organizers,
    partners,
    partnerNames: partners && input.partnerNames,
  };
}
