import { describe, expect, it } from 'vitest';
import { getModule, moduleTypes } from './registry';
import { stepArts, stepCategories, stepKind, stepKinds } from './steps';
import { saveActivityInputSchema } from '../schemas/activity';

/** What the editor fills in before the organizer types anything (briefings need a text). */
const base: Record<string, Record<string, unknown>> = {
  gathering: {},
  transport: { mode: 'bus' },
  meal: {},
  ticketed: {},
  free_time: {},
  briefing: { body: { default: 'Welcome!' } },
  custom: {},
};

describe('step gallery', () => {
  it('gives every kind a unique id, a known module, category and look', () => {
    const ids = stepKinds.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const kind of stepKinds) {
      expect(moduleTypes).toContain(kind.type);
      expect(stepCategories).toContain(kind.category);
      expect(stepArts).toContain(kind.art);
    }
  });

  it('starts every kind from a config its module accepts', () => {
    for (const kind of stepKinds) {
      const config = { ...base[kind.type], ...('config' in kind ? kind.config : {}) };
      const parsed = getModule(kind.type).configSchema.safeParse(config);
      expect(parsed.success, kind.id).toBe(true);
    }
  });

  it('has a step in every category, and every category has a step', () => {
    for (const category of stepCategories)
      expect(stepKinds.some((k) => k.category === category)).toBe(true);
  });

  it('looks kinds up by id', () => {
    expect(stepKind('zoo')).toMatchObject({ type: 'ticketed', art: 'zoo' });
    expect(stepKind('nope')).toBeUndefined();
  });

  it('stores the look with the activity, and refuses an unknown one', () => {
    const activity = {
      tripId: 'abc123',
      type: 'ticketed',
      title: { default: 'Zoo visit' },
      startAt: '2027-06-01T08:00:00.000Z',
      config: {},
    };
    expect(saveActivityInputSchema.parse({ ...activity, art: 'zoo' }).art).toBe('zoo');
    expect(saveActivityInputSchema.parse(activity).art).toBeUndefined();
    expect(saveActivityInputSchema.safeParse({ ...activity, art: 'dragon' }).success).toBe(false);
  });
});
