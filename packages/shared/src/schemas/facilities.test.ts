import { describe, expect, it } from 'vitest';
import {
  activityFacilitiesSchema,
  coverage,
  facilitiesFor,
  facilityGaps,
  groupSupportSchema,
  needsOf,
} from './facilities';
import { tripSettingsSchema } from './trip';
import { hasNeeds, travelProfileSchema } from './profile';

describe('facilities', () => {
  it('describes a step: each facility once, with a note and a distance', () => {
    const ok = activityFacilitiesSchema.parse({
      items: [
        { kind: 'toilet', status: 'yes', distanceMeters: 50 },
        { kind: 'stepFree', status: 'limited', note: 'Two steps at the entrance' },
      ],
      terrain: 'gentle',
      walkMeters: 400,
    });
    expect(ok.items).toHaveLength(2);
    expect(
      activityFacilitiesSchema.safeParse({
        items: [
          { kind: 'toilet', status: 'yes' },
          { kind: 'toilet', status: 'no' },
        ],
      }).success,
    ).toBe(false);
    expect(
      activityFacilitiesSchema.safeParse({ items: [{ kind: 'jacuzzi', status: 'yes' }] }).success,
    ).toBe(false);
  });

  it("keeps the group's own support to what a group can bring along", () => {
    expect(groupSupportSchema.safeParse([{ kind: 'defibrillator', status: 'yes' }]).success).toBe(
      true,
    );
    expect(groupSupportSchema.safeParse([{ kind: 'elevator', status: 'yes' }]).success).toBe(false);
    expect(tripSettingsSchema.parse({}).groupSupport).toEqual([]);
  });

  it("matches a member's needs to the facilities that answer them", () => {
    const profile = travelProfileSchema.parse({
      accessibility: { wheelchair: true, coldMedication: true, motionSickness: true },
    });
    const needs = needsOf(profile.accessibility);
    expect(needs).toEqual(['wheelchair', 'coldMedication']);
    expect(facilitiesFor(needs)).toEqual([
      'stepFree',
      'elevator',
      'parking',
      'accessibleToilet',
      'fridge',
      'wheelchairLoan',
    ]);
    expect(hasNeeds(travelProfileSchema.parse({ accessibility: { restBreaks: true } }))).toBe(true);
  });

  it('names the gaps for a member: missing, limited or not described', () => {
    const step = {
      items: [
        { kind: 'toilet' as const, status: 'yes' as const },
        { kind: 'seating' as const, status: 'limited' as const },
        { kind: 'shelter' as const, status: 'no' as const },
      ],
    };
    expect(facilityGaps(step, ['restBreaks', 'restrooms'])).toEqual([
      { kind: 'seating', status: 'limited' },
      { kind: 'accessibleToilet', status: 'unknown' },
      { kind: 'shelter', status: 'no' },
    ]);
    expect(facilityGaps(step, [])).toEqual([]);
  });

  it('counts how many steps offer a facility', () => {
    const steps = [
      { facilities: { items: [{ kind: 'toilet' as const, status: 'yes' as const }] } },
      { facilities: { items: [{ kind: 'toilet' as const, status: 'limited' as const }] } },
      { facilities: null },
    ];
    expect(coverage(steps, 'toilet')).toEqual({ yes: 1, limited: 1, no: 0, unknown: 1 });
  });
});
