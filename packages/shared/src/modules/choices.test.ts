import { describe, expect, it } from 'vitest';
import { deadlineFromPreset, presetOfDeadline } from '../actions';
import { invitableRoles } from '../schemas/invitation';
import { saveActivityInputSchema } from '../schemas/activity';
import { askForHelpInputSchema } from '../schemas/help';
import { isGuideRole } from '../roles';
import {
  enabledTravelWays,
  mealConfigSchema,
  transportConfigSchema,
  travelNeedsChoice,
  validateTravelChoice,
} from './configs';
import { mealDefaultChoice, moduleActionsFor, travelDefaultChoice } from './registry';

const menu = mealConfigSchema.parse({
  menuMode: 'choose',
  courses: [
    {
      id: 'main',
      title: { default: 'Main' },
      dishes: [
        { id: 'cod', name: { default: 'Baked cod' } },
        { id: 'veg', name: { default: 'Root vegetables' } },
      ],
    },
  ],
});

const base = {
  tripId: 'trip1',
  title: { default: 'Leg' },
  startAt: '2027-06-18T10:30:00.000Z',
};

describe('travel options', () => {
  it('keeps legs saved before travel options as group transport with nothing to choose', () => {
    const old = transportConfigSchema.parse({ mode: 'bus', operator: 'Buss AB' });
    expect(enabledTravelWays(old)).toEqual(['group']);
    expect(travelNeedsChoice(old)).toBe(false);
    expect(moduleActionsFor({ type: 'transport', config: old, participation: 'everyone' })).toEqual(
      [],
    );
  });

  it('asks members to choose when there are several ways, or shared rides', () => {
    const both = transportConfigSchema.parse({ mode: 'bus', travel: { rideshare: true } });
    expect(enabledTravelWays(both)).toEqual(['group', 'rideshare']);
    expect(travelNeedsChoice(both)).toBe(true);
    const ridesOnly = transportConfigSchema.parse({
      mode: 'car',
      travel: { group: false, rideshare: true },
    });
    expect(travelNeedsChoice(ridesOnly)).toBe(true);
    const ownOnly = transportConfigSchema.parse({
      mode: 'train',
      travel: { group: false, own: true },
    });
    expect(travelNeedsChoice(ownOnly)).toBe(false);
  });

  it('gives the travel action a default fallback only for an offered way', () => {
    const config = transportConfigSchema.parse({
      mode: 'bus',
      travel: { rideshare: true, defaultWay: 'group' },
    });
    expect(travelDefaultChoice(config)).toEqual({ way: 'group' });
    const [spec] = moduleActionsFor({ type: 'transport', config, participation: 'everyone' });
    expect(spec).toMatchObject({
      moduleKey: 'travel',
      kind: 'choose',
      choiceKind: 'travel',
      fallback: { type: 'default', defaultValue: { way: 'group' } },
    });
    const stale = transportConfigSchema.parse({
      mode: 'bus',
      travel: { rideshare: true, defaultWay: 'own' },
    });
    expect(travelDefaultChoice(stale)).toBeUndefined();
  });

  it('checks a travel choice against the offered ways', () => {
    const config = transportConfigSchema.parse({ mode: 'bus', travel: { rideshare: true } });
    expect(validateTravelChoice(config, { way: 'group' })).toBeNull();
    expect(validateTravelChoice(config, { way: 'rideshare', drive: { seats: 3 } })).toBeNull();
    expect(validateTravelChoice(config, { way: 'rideshare', rideWith: 'm1' })).toBeNull();
    expect(validateTravelChoice(config, { way: 'own' })).toMatch(/not offered/);
    expect(validateTravelChoice(config, { way: 'group', rideWith: 'm1' })).toMatch(/Only shared/);
    expect(
      validateTravelChoice(config, { way: 'rideshare', drive: { seats: 2 }, rideWith: 'm1' }),
    ).toMatch(/driver/);
  });

  it('refuses a leg with no way to travel, or a default that is not offered', () => {
    const none = saveActivityInputSchema.safeParse({
      ...base,
      type: 'transport',
      config: { mode: 'bus', travel: { group: false } },
    });
    expect(none.success).toBe(false);
    const wrongDefault = saveActivityInputSchema.safeParse({
      ...base,
      type: 'transport',
      config: { mode: 'bus', travel: { defaultWay: 'rideshare' } },
    });
    expect(wrongDefault.success).toBe(false);
    expect(
      saveActivityInputSchema.safeParse({
        ...base,
        type: 'transport',
        config: {
          mode: 'bus',
          from: { name: 'Office', geo: { lat: 59.33, lng: 18.06 } },
          travel: { rideshare: true, own: true, defaultWay: 'own' },
        },
      }).success,
    ).toBe(true);
  });
});

describe('meal default choice', () => {
  it('becomes the menu action fallback when it is a valid choice', () => {
    const config = { ...menu, defaultChoice: { dishes: { main: 'veg' } } };
    expect(mealDefaultChoice(config)).toEqual({ dishes: { main: 'veg' } });
    const [spec] = moduleActionsFor({ type: 'meal', config, participation: 'everyone' });
    expect(spec?.fallback).toEqual({ type: 'default', defaultValue: { dishes: { main: 'veg' } } });
  });

  it('keeps choices open without a default', () => {
    const [spec] = moduleActionsFor({ type: 'meal', config: menu, participation: 'everyone' });
    expect(spec?.fallback).toEqual({ type: 'keep_open' });
  });

  it('refuses a default dish that is not on the menu', () => {
    const parsed = saveActivityInputSchema.safeParse({
      ...base,
      type: 'meal',
      config: { ...menu, defaultChoice: { dishes: { main: 'steak' } } },
    });
    expect(parsed.success).toBe(false);
    expect(mealDefaultChoice({ ...menu, defaultChoice: { dishes: { main: 'steak' } } })).toBe(
      undefined,
    );
  });
});

describe('deadline presets', () => {
  const start = { date: '2027-06-18', time: '12:30' };
  const zone = 'Europe/Stockholm';

  it('counts back from the start in the trip time zone', () => {
    expect(deadlineFromPreset('30m', start, zone).toISOString()).toBe('2027-06-18T10:00:00.000Z');
    expect(deadlineFromPreset('1h', start, zone).toISOString()).toBe('2027-06-18T09:30:00.000Z');
    expect(deadlineFromPreset('3h', start, zone).toISOString()).toBe('2027-06-18T07:30:00.000Z');
    expect(deadlineFromPreset('eve', start, zone).toISOString()).toBe('2027-06-17T16:00:00.000Z');
  });

  it('recognizes a stored deadline as its preset, and anything else as custom', () => {
    expect(presetOfDeadline(new Date('2027-06-17T16:00:00.000Z'), start, zone)).toBe('eve');
    expect(presetOfDeadline(new Date('2027-06-18T09:30:00.000Z'), start, zone)).toBe('1h');
    expect(presetOfDeadline(new Date('2027-06-18T09:00:00.000Z'), start, zone)).toBeNull();
  });
});

describe('guides and help requests', () => {
  it('makes organizers and group guides the ones who get help requests', () => {
    expect(invitableRoles).toContain('helper');
    expect(isGuideRole('owner')).toBe(true);
    expect(isGuideRole('co_organizer')).toBe(true);
    expect(isGuideRole('helper')).toBe(true);
    expect(isGuideRole('member')).toBe(false);
  });

  it('needs a location to share, and a place or a message when lost', () => {
    const ok = askForHelpInputSchema.safeParse({
      tripId: 't1',
      kind: 'lost',
      location: { lat: 59.3, lng: 18.1, accuracy: 20 },
      shareMinutes: 30,
    });
    expect(ok.success).toBe(true);
    expect(askForHelpInputSchema.safeParse({ tripId: 't1', kind: 'lost' }).success).toBe(false);
    expect(
      askForHelpInputSchema.safeParse({ tripId: 't1', kind: 'other', shareMinutes: 30 }).success,
    ).toBe(false);
    expect(
      askForHelpInputSchema.safeParse({
        tripId: 't1',
        kind: 'lost',
        location: { lat: 59.3, lng: 18.1 },
        shareMinutes: 45,
      }).success,
    ).toBe(false);
    expect(
      askForHelpInputSchema.safeParse({ tripId: 't1', kind: 'ticket', message: 'Which train?' })
        .success,
    ).toBe(true);
  });
});
