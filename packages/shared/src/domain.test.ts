import { describe, expect, it } from 'vitest';
import { actionProgress, deadlineUrgency, openActionsFor, type ActionState } from './actions';
import { conflictRank, dishConflicts, sortBySafety, worstSeverity } from './conflicts';
import { createPartnerLinkInputSchema, pinRequired } from './partners';
import { canStartTrips } from './roles';
import { maskEmail, parseEmailList } from './schemas/invitation';
import { hasNeeds, normalizeConsent, toSnapshot, travelProfileSchema } from './schemas/profile';
import { calendarDays, utcToZonedTime, zonedDateTimeToUtc } from './time';

const nutAllergy = toSnapshot({
  allergies: [{ code: 'tree_nuts', severity: 'severe', adrenalinePen: true }],
  intolerances: [{ code: 'milk', severity: 'intolerance' }],
});

describe('dish conflicts', () => {
  it('flags a severe allergy with the adrenaline pen', () => {
    const conflicts = dishConflicts({ allergens: ['tree_nuts'], diets: [] }, nutAllergy);
    expect(conflicts).toEqual([
      { kind: 'allergen', code: 'tree_nuts', severity: 'severe', adrenalinePen: true },
    ]);
    expect(conflictRank(conflicts)).toBe(4);
  });

  it('lets a lactose-free label settle a milk intolerance, but not a milk allergy', () => {
    const lactoseFree = { allergens: ['milk' as const], diets: ['lactose_free' as const] };
    expect(dishConflicts(lactoseFree, nutAllergy)).toEqual([]);
    const allergic = toSnapshot({ allergies: [{ code: 'milk', severity: 'allergy' }] });
    expect(dishConflicts(lactoseFree, allergic)).toHaveLength(1);
  });

  it('checks diets against dish labels', () => {
    const vegan = toSnapshot({ dietType: 'vegan' });
    expect(dishConflicts({ allergens: [], diets: ['vegetarian'] }, vegan)).toEqual([
      { kind: 'diet', diet: 'vegan' },
    ]);
    expect(dishConflicts({ allergens: [], diets: ['vegan'] }, vegan)).toEqual([]);
    const pescetarian = toSnapshot({ dietType: 'pescetarian' });
    expect(dishConflicts({ allergens: ['fish'], diets: [] }, pescetarian)).toEqual([]);
  });

  it('sorts conflicting dishes last, worst last, keeping menu order otherwise', () => {
    const dishes = [
      { id: 'nuts', allergens: ['tree_nuts' as const], diets: [] },
      { id: 'cheese', allergens: ['milk' as const], diets: [] },
      { id: 'plain', allergens: [], diets: [] },
      { id: 'plain2', allergens: [], diets: [] },
    ];
    expect(sortBySafety(dishes, nutAllergy).map((d) => d.dish.id)).toEqual([
      'plain',
      'plain2',
      'cheese',
      'nuts',
    ]);
  });

  it('reports the worst severity a member listed', () => {
    expect(worstSeverity(nutAllergy)).toBe('severe');
    expect(worstSeverity(null)).toBeNull();
  });
});

describe('travel profile', () => {
  it('lists each allergen once', () => {
    const twice = travelProfileSchema.safeParse({
      allergies: [
        { code: 'eggs', severity: 'allergy' },
        { code: 'eggs', severity: 'severe' },
      ],
    });
    expect(twice.success).toBe(false);
  });

  it('keeps phone and emergency contact out of the trip snapshot', () => {
    const snapshot = toSnapshot({
      phone: '+46 70 000 00 00',
      emergencyContact: { name: 'Sam', phone: '+46 70 111 11 11' },
    }) as Record<string, unknown>;
    expect(snapshot.phone).toBeUndefined();
    expect(snapshot.emergencyContact).toBeUndefined();
  });

  it('knows when a profile has needs', () => {
    expect(hasNeeds(toSnapshot({}))).toBe(false);
    expect(hasNeeds(nutAllergy)).toBe(true);
    expect(hasNeeds(toSnapshot({ alcohol: 'no' }))).toBe(true);
  });

  it('never shares with partners what organizers may not see', () => {
    expect(normalizeConsent({ organizers: false, partners: true, partnerNames: true })).toEqual({
      organizers: false,
      partners: false,
      partnerNames: false,
    });
  });
});

describe('open actions', () => {
  const actions: ActionState[] = [
    {
      id: 'rsvp',
      activityId: 'boat',
      kind: 'rsvp',
      required: true,
      audience: 'everyone',
      moduleKey: 'rsvp',
    },
    {
      id: 'boatMenu',
      activityId: 'boat',
      kind: 'choose',
      required: true,
      audience: 'participants',
    },
    {
      id: 'lunch',
      activityId: 'lunch',
      kind: 'choose',
      required: true,
      audience: 'everyone',
      deadline: '2027-06-17T16:00:00Z',
    },
    { id: 'optional', kind: 'answer', required: false, audience: 'everyone' },
  ];
  const now = new Date('2027-06-17T12:00:00Z');

  it('asks participants only once they join, and sorts by deadline', () => {
    expect(openActionsFor(actions, [], now).map((o) => o.action.id)).toEqual(['lunch', 'rsvp']);
    const joined = [{ actionId: 'rsvp', status: 'done' as const, value: { answer: 'yes' } }];
    expect(openActionsFor(actions, joined, now).map((o) => o.action.id)).toEqual([
      'lunch',
      'boatMenu',
    ]);
  });

  it('counts progress over applicable required actions', () => {
    const declined = [{ actionId: 'rsvp', status: 'done' as const, value: { answer: 'no' } }];
    expect(actionProgress(actions, declined)).toEqual({ done: 1, total: 2 });
  });

  it('grades deadlines', () => {
    expect(deadlineUrgency('2027-06-17T16:00:00Z', now)).toBe('urgent');
    expect(deadlineUrgency('2027-06-19T16:00:00Z', now)).toBe('soon');
    expect(deadlineUrgency('2027-06-30T16:00:00Z', now)).toBe('relaxed');
    expect(deadlineUrgency('2027-06-16T16:00:00Z', now)).toBe('overdue');
    expect(deadlineUrgency(undefined, now)).toBe('none');
  });
});

describe('email lists', () => {
  it('reads pasted lists and CSV, dedupes and lower-cases', () => {
    const text = `name,email\n"Maria", Maria@Example.se\nAhmed <ahmed@example.se>; maria@example.se\nnot-an-email@ ,x`;
    expect(parseEmailList(text)).toEqual({
      valid: ['maria@example.se', 'ahmed@example.se'],
      invalid: ['not-an-email@'],
    });
  });

  it('masks an address for display', () => {
    expect(maskEmail('maria@example.se')).toBe('m•••@example.se');
  });
});

describe('partner links', () => {
  const base = { partnerId: 'p1', activityIds: ['a1'] };

  it('always includes activity:read', () => {
    const parsed = createPartnerLinkInputSchema.parse({ ...base, scopes: ['headcount:read'] });
    expect(parsed.scopes).toEqual(['activity:read', 'headcount:read']);
  });

  it('requires a PIN when names are shared (Q8)', () => {
    expect(pinRequired(['names:read'])).toBe(true);
    expect(
      createPartnerLinkInputSchema.safeParse({ ...base, scopes: ['names:read'] }).success,
    ).toBe(false);
    expect(
      createPartnerLinkInputSchema.safeParse({ ...base, scopes: ['names:read'], pin: '4821' })
        .success,
    ).toBe(true);
  });

  it('refuses scopes that Phase 2 does not implement', () => {
    expect(createPartnerLinkInputSchema.safeParse({ ...base, scopes: ['chat'] }).success).toBe(
      false,
    );
  });
});

describe('zoned times', () => {
  it('converts a local time in the trip time zone to UTC and back', () => {
    const utc = zonedDateTimeToUtc('2027-06-18', '12:30', 'Europe/Stockholm');
    expect(utc.toISOString()).toBe('2027-06-18T10:30:00.000Z');
    expect(utcToZonedTime(utc, 'Europe/Stockholm')).toBe('12:30');
  });

  it('handles the winter offset', () => {
    expect(zonedDateTimeToUtc('2027-01-15', '08:00', 'Europe/Stockholm').toISOString()).toBe(
      '2027-01-15T07:00:00.000Z',
    );
  });

  it('lists the days of a trip', () => {
    expect(calendarDays('2027-06-29', '2027-07-01')).toEqual([
      '2027-06-29',
      '2027-06-30',
      '2027-07-01',
    ]);
  });
});

describe('who may start a trip', () => {
  it('lets organizers and new accounts start one, but not people who only take part', () => {
    expect(canStartTrips([])).toBe(true);
    expect(canStartTrips(['member', 'owner'])).toBe(true);
    expect(canStartTrips(['co_organizer'])).toBe(true);
    expect(canStartTrips(['member'])).toBe(false);
    expect(canStartTrips(['member', 'helper'])).toBe(false);
  });
});
