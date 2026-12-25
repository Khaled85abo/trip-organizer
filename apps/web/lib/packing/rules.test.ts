import { describe, expect, it } from 'vitest';
import { countries } from '@trip-organizer/shared';
import type { TimelineActivity } from '@/lib/parse/timeline';
import { buildPackingList, itemsForDay } from './rules';

const step = (id: string, over: Partial<TimelineActivity>): TimelineActivity => ({
  id,
  type: 'custom',
  title: { default: id },
  description: null,
  startAt: '2027-06-18T08:00:00.000Z',
  endAt: null,
  allDay: false,
  location: null,
  participation: 'everyone',
  capacity: null,
  choiceDeadline: null,
  config: {},
  art: null,
  facilities: null,
  status: 'planned',
  liveStatus: null,
  updatedAt: '2027-06-01T00:00:00.000Z',
  ...over,
});

const base = { profile: null, country: null, timeZone: 'Europe/Stockholm' };

describe('buildPackingList', () => {
  it('reads the steps, merging what several ask for', () => {
    const items = buildPackingList({
      ...base,
      activities: [
        step('spa', { art: 'spa' }),
        step('beach', { art: 'beach', startAt: '2027-06-19T09:00:00.000Z' }),
        step('kayak', { art: 'kayak', status: 'cancelled' }),
        step('museum', {
          type: 'ticketed',
          art: 'museum',
          config: { whatToBring: [{ default: 'Student card' }] },
        }),
      ],
    });
    const swimsuit = items.find((i) => i.key === 'swimsuit')!;
    expect(swimsuit.reasons.map((r) => r.activityId)).toEqual(['spa', 'beach']);
    expect(swimsuit.days).toEqual(['2027-06-18', '2027-06-19']);
    expect(items.find((i) => i.key === 'wetClothes')).toBeUndefined();
    expect(items.find((i) => i.key === 'tickets')).toBeDefined();
    expect(items.find((i) => i.id === 'bring:museum:0')?.text).toEqual({ default: 'Student card' });
  });

  it('reads the weather only for steps outside', () => {
    const items = buildPackingList({
      ...base,
      activities: [step('hike', { art: 'hiking' }), step('museum', { art: 'museum' })],
      weatherAt: (a) =>
        a.id === 'hike'
          ? { tempC: 2, condition: 'rain', isDay: true }
          : { tempC: 30, condition: 'clear', isDay: true },
    });
    const keys = items.map((i) => i.key);
    expect(keys).toEqual(expect.arrayContaining(['rainJacket', 'warmLayers', 'hikingBoots']));
    expect(keys).not.toContain('sunCream');
  });

  it('adds the member’s needs, the facilities and the destination', () => {
    const items = buildPackingList({
      ...base,
      country: countries.SY!,
      activities: [
        step('trail', {
          art: 'walk',
          facilities: { items: [{ kind: 'water', status: 'no' }] },
        }),
      ],
      profile: {
        dietType: 'none',
        intolerances: [],
        allergies: [{ code: 'peanuts', severity: 'severe', adrenalinePen: true }],
        accessibility: { coldMedication: true },
      },
    });
    const keys = items.map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'waterBottle',
        'adrenalinePens',
        'safeSnacks',
        'coolBag',
        'plugAdapter',
        'modestClothes',
        'powerBank',
      ]),
    );
    expect(items.find((i) => i.key === 'plugAdapter')?.values).toEqual({
      plugs: 'C, E, L',
      volts: 220,
    });
    expect(itemsForDay(items, '2027-06-18').map((i) => i.key)).toEqual([
      'comfortableShoes',
      'waterBottle',
    ]);
  });
});
