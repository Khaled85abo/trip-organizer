import { describe, expect, it } from 'vitest';
import { saveActivityInputSchema } from '../schemas/activity';
import { mealConfigSchema, validateMealChoice, type MealConfig } from './configs';
import { moduleActionsFor, moduleTypes } from './registry';

const menu: MealConfig = mealConfigSchema.parse({
  menuMode: 'choose',
  askDrinks: true,
  courses: [
    {
      id: 'main',
      title: { default: 'Main' },
      dishes: [
        { id: 'cod', name: { default: 'Baked cod' }, allergens: ['fish', 'milk'] },
        { id: 'veg', name: { default: 'Root vegetables' }, diets: ['vegan'] },
      ],
    },
  ],
});

const activity = {
  tripId: 'trip1',
  title: { default: 'Lunch' },
  startAt: '2027-06-18T10:30:00.000Z',
};

describe('saveActivityInputSchema', () => {
  it('validates the config with the module schema chosen by type', () => {
    expect(
      saveActivityInputSchema.safeParse({ ...activity, type: 'meal', config: menu }).success,
    ).toBe(true);
    const wrong = saveActivityInputSchema.safeParse({
      ...activity,
      type: 'transport',
      config: menu,
    });
    expect(wrong.success).toBe(false);
  });

  it('refuses unknown config keys, so nothing unvalidated is stored', () => {
    const res = saveActivityInputSchema.safeParse({
      ...activity,
      type: 'custom',
      config: { body: { default: 'Hi' }, script: '<x>' },
    });
    expect(res.success).toBe(false);
  });

  it('requires choices to close before the activity starts', () => {
    const res = saveActivityInputSchema.safeParse({
      ...activity,
      type: 'meal',
      config: menu,
      choiceDeadline: '2027-06-18T11:00:00.000Z',
    });
    expect(res.success).toBe(false);
  });

  it('refuses duplicate dish ids across courses', () => {
    const config = {
      menuMode: 'choose',
      courses: [
        { id: 'a', title: { default: 'A' }, dishes: [{ id: 'x', name: { default: 'X' } }] },
        { id: 'b', title: { default: 'B' }, dishes: [{ id: 'x', name: { default: 'Y' } }] },
      ],
    };
    expect(mealConfigSchema.safeParse(config).success).toBe(false);
  });

  it('has a schema for every Phase 2 module', () => {
    expect(moduleTypes).toHaveLength(7);
  });
});

describe('validateMealChoice', () => {
  it('accepts one dish per course and a drink preference', () => {
    expect(validateMealChoice(menu, { dishes: { main: 'cod' }, alcohol: 'no' })).toBeNull();
  });

  it('refuses missing courses, unknown dishes and missing drinks', () => {
    expect(validateMealChoice(menu, { dishes: {}, alcohol: 'no' })).toMatch(/every course/);
    expect(validateMealChoice(menu, { dishes: { main: 'steak' }, alcohol: 'no' })).toMatch(
      /not on the menu/,
    );
    expect(validateMealChoice(menu, { dishes: { main: 'cod' } })).toMatch(/drink/);
  });
});

describe('moduleActionsFor', () => {
  it('adds a choose action to a meal with a choice', () => {
    const actions = moduleActionsFor({ type: 'meal', config: menu, participation: 'everyone' });
    expect(actions).toEqual([
      expect.objectContaining({ moduleKey: 'menu', kind: 'choose', audience: 'everyone' }),
    ]);
  });

  it('adds nothing to a set menu without drinks', () => {
    const config = { ...menu, menuMode: 'set', askDrinks: false };
    expect(moduleActionsFor({ type: 'meal', config, participation: 'everyone' })).toEqual([]);
  });

  it('asks everyone to RSVP to an opt-in activity, and only participants to choose', () => {
    const actions = moduleActionsFor({ type: 'meal', config: menu, participation: 'opt_in' });
    expect(actions.map((a) => [a.moduleKey, a.audience])).toEqual([
      ['rsvp', 'everyone'],
      ['menu', 'participants'],
    ]);
  });

  it('adds a required acknowledgement to a briefing', () => {
    const actions = moduleActionsFor({
      type: 'briefing',
      config: { body: { default: 'Life jackets on.' } },
      participation: 'everyone',
    });
    expect(actions).toEqual([
      expect.objectContaining({ moduleKey: 'ack', kind: 'acknowledge', required: true }),
    ]);
  });
});
