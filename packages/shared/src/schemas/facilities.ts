import { z } from 'zod';

/**
 * Facilities (docs/04-features.md#facilities-for-access-and-health): what a
 * step offers for senior members and members with medical conditions, and
 * what the group always has with it. Organizers describe them; every member
 * reads them; a member's own needs (from their travel profile, on their own
 * device) decide which ones are shown first. No member data is stored here.
 */
export const facilityKinds = [
  'stepFree',
  'elevator',
  'seating',
  'shortWalk',
  'parking',
  'toilet',
  'accessibleToilet',
  'shelter',
  'water',
  'quietRoom',
  'firstAid',
  'defibrillator',
  'medicalCare',
  'pharmacy',
  'fridge',
  'power',
  'hearingLoop',
  'assistance',
  'wheelchairLoan',
] as const;
export type FacilityKind = (typeof facilityKinds)[number];

export const facilityGroups = {
  moving: ['stepFree', 'elevator', 'seating', 'shortWalk', 'parking', 'wheelchairLoan'],
  comfort: ['toilet', 'accessibleToilet', 'shelter', 'water', 'quietRoom'],
  health: ['firstAid', 'defibrillator', 'medicalCare', 'pharmacy', 'fridge', 'power'],
  help: ['hearingLoop', 'assistance'],
} as const satisfies Record<string, readonly FacilityKind[]>;
export type FacilityGroup = keyof typeof facilityGroups;

/** What the group itself brings along, whatever the place: a first-aid kit, a defibrillator, … */
export const groupSupportKinds = [
  'firstAid',
  'defibrillator',
  'assistance',
  'wheelchairLoan',
  'fridge',
  'power',
  'water',
] as const satisfies readonly FacilityKind[];

/** `yes`: there; `limited`: there, with a catch the note explains; `no`: not there. */
export const facilityStatuses = ['yes', 'limited', 'no'] as const;
export type FacilityStatus = (typeof facilityStatuses)[number];

export const facilityEntrySchema = z.strictObject({
  kind: z.enum(facilityKinds),
  status: z.enum(facilityStatuses),
  /** "Behind the reception", "Two steps at the entrance", "Ask the captain". */
  note: z.string().trim().max(160).optional(),
  /** How far from the meeting place, when it is not right there. */
  distanceMeters: z.number().int().min(0).max(20_000).optional(),
});
export type FacilityEntry = z.infer<typeof facilityEntrySchema>;

const entries = (max: number) =>
  z
    .array(facilityEntrySchema)
    .max(max)
    .refine((list) => new Set(list.map((e) => e.kind)).size === list.length, {
      message: 'Each facility once',
    });

export const terrains = ['flat', 'gentle', 'steep', 'stairs', 'uneven'] as const;
export type Terrain = (typeof terrains)[number];

export const activityFacilitiesSchema = z.strictObject({
  items: entries(facilityKinds.length).default([]),
  /** The ground members walk on to get there and around. */
  terrain: z.enum(terrains).optional(),
  /** About how far members walk at this step, in metres. */
  walkMeters: z.number().int().min(0).max(50_000).optional(),
  note: z.string().trim().max(300).optional(),
});
export type ActivityFacilities = z.infer<typeof activityFacilitiesSchema>;

export const groupSupportSchema = entries(groupSupportKinds.length).refine(
  (list) => list.every((e) => (groupSupportKinds as readonly string[]).includes(e.kind)),
  { message: 'Not something a group brings along' },
);

/** The travel-profile needs that facilities answer (`accessibility` in the profile). */
export const facilityNeeds = [
  'wheelchair',
  'reducedMobility',
  'hearing',
  'vision',
  'restrooms',
  'restBreaks',
  'coldMedication',
  'medicalDevice',
] as const;
export type FacilityNeed = (typeof facilityNeeds)[number];

export const facilitiesForNeed: Record<FacilityNeed, readonly FacilityKind[]> = {
  wheelchair: ['stepFree', 'accessibleToilet', 'elevator', 'parking', 'wheelchairLoan'],
  reducedMobility: ['stepFree', 'elevator', 'seating', 'shortWalk', 'parking'],
  hearing: ['hearingLoop'],
  vision: ['assistance'],
  restrooms: ['toilet', 'accessibleToilet'],
  restBreaks: ['seating', 'shelter'],
  coldMedication: ['fridge'],
  medicalDevice: ['power'],
};

/** The needs a member has ticked in their profile's accessibility section. */
export function needsOf(
  accessibility: Partial<Record<string, unknown>> | undefined,
): FacilityNeed[] {
  return facilityNeeds.filter((need) => accessibility?.[need] === true);
}

/** Facilities that matter for these needs, in the order of `facilityKinds`. */
export function facilitiesFor(needs: readonly FacilityNeed[]): FacilityKind[] {
  const wanted = new Set(needs.flatMap((need) => facilitiesForNeed[need]));
  return facilityKinds.filter((kind) => wanted.has(kind));
}

/** A step's entry for a facility, or undefined when the organizer has not said. */
export function facilityAt(
  facilities: Pick<ActivityFacilities, 'items'> | null | undefined,
  kind: FacilityKind,
): FacilityEntry | undefined {
  return facilities?.items?.find((e) => e.kind === kind);
}

/**
 * What a member should know before a step: the facilities their needs call
 * for that the step lacks (`no`), has only partly (`limited`), or that nobody
 * has described yet (`unknown`). Empty when everything they need is there.
 */
export function facilityGaps(
  facilities: Pick<ActivityFacilities, 'items'> | null | undefined,
  needs: readonly FacilityNeed[],
): { kind: FacilityKind; status: 'no' | 'limited' | 'unknown' }[] {
  return facilitiesFor(needs).flatMap((kind) => {
    const entry = facilityAt(facilities, kind);
    if (entry?.status === 'yes') return [];
    return [
      { kind, status: entry?.status === 'no' ? 'no' : entry ? 'limited' : 'unknown' },
    ] as const;
  });
}

/** Steps that offer a facility, out of those that say anything about it: "toilets at 5 of 6 steps". */
export function coverage(
  steps: readonly { facilities?: Pick<ActivityFacilities, 'items'> | null }[],
  kind: FacilityKind,
): { yes: number; limited: number; no: number; unknown: number } {
  const count = { yes: 0, limited: 0, no: 0, unknown: 0 };
  for (const step of steps) count[facilityAt(step.facilities, kind)?.status ?? 'unknown'] += 1;
  return count;
}
