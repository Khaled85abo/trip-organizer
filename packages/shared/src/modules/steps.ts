import type { ModuleType, Participation } from './registry';

/**
 * The step gallery (docs/03-activity-modules.md#step-gallery): the kinds of
 * step an organizer picks from when adding to the plan. A step kind is a
 * module with a head start (a boat trip is a transport leg by boat, a zoo
 * visit is a ticketed activity) and its own live illustration. The module
 * decides what members do; the kind decides how the step looks and starts.
 */

/** Looks an activity can take: the live illustrations in the web app's art. */
export const stepArts = [
  'pin',
  'bus',
  'train',
  'ferry',
  'sailboat',
  'plane',
  'car',
  'meal',
  'coffee',
  'dinner',
  'grill',
  'ticket',
  'museum',
  'concert',
  'zoo',
  'aquarium',
  'ferris',
  'binoculars',
  'birdwatching',
  'hiking',
  'beach',
  'kayak',
  'walk',
  'campfire',
  'aurora',
  'spa',
  'sauna',
  'shield',
  'megaphone',
  'workshop',
  'party',
  'hotel',
  'camera',
  'shopping',
  'sparkles',
] as const;
export type StepArt = (typeof stepArts)[number];

export function isStepArt(value: unknown): value is StepArt {
  return typeof value === 'string' && (stepArts as readonly string[]).includes(value);
}

export const stepCategories = [
  'travel',
  'food',
  'experiences',
  'outdoors',
  'wellbeing',
  'together',
] as const;
export type StepCategory = (typeof stepCategories)[number];

export interface StepKind {
  id: string;
  category: StepCategory;
  type: ModuleType;
  art: StepArt;
  /** Merged over the module's defaults when the step is created. */
  config?: Record<string, unknown>;
  /** Local start time the editor suggests (`HH:mm`). */
  startTime?: string;
  participation?: Participation;
}

export const stepKinds = [
  // Getting there
  { id: 'meetingPoint', category: 'travel', type: 'gathering', art: 'pin', startTime: '08:30' },
  { id: 'bus', category: 'travel', type: 'transport', art: 'bus', config: { mode: 'bus' } },
  { id: 'train', category: 'travel', type: 'transport', art: 'train', config: { mode: 'train' } },
  { id: 'ferry', category: 'travel', type: 'transport', art: 'ferry', config: { mode: 'ferry' } },
  {
    id: 'boatTrip',
    category: 'travel',
    type: 'transport',
    art: 'sailboat',
    config: { mode: 'boat' },
  },
  { id: 'flight', category: 'travel', type: 'transport', art: 'plane', config: { mode: 'flight' } },
  {
    id: 'carpool',
    category: 'travel',
    type: 'transport',
    art: 'car',
    config: {
      mode: 'car',
      travel: { group: false, rideshare: true, own: true, defaultWay: 'own' },
    },
  },
  // Food and drink
  {
    id: 'breakfast',
    category: 'food',
    type: 'meal',
    art: 'coffee',
    startTime: '08:00',
    config: { mealKind: 'breakfast', menuMode: 'buffet' },
  },
  {
    id: 'lunch',
    category: 'food',
    type: 'meal',
    art: 'meal',
    startTime: '12:00',
    config: { mealKind: 'lunch' },
  },
  {
    id: 'fika',
    category: 'food',
    type: 'meal',
    art: 'coffee',
    startTime: '15:00',
    config: { mealKind: 'fika', menuMode: 'set' },
  },
  {
    id: 'dinner',
    category: 'food',
    type: 'meal',
    art: 'dinner',
    startTime: '19:00',
    config: { mealKind: 'dinner', askDrinks: true },
  },
  {
    id: 'barbecue',
    category: 'food',
    type: 'meal',
    art: 'grill',
    startTime: '18:00',
    config: { mealKind: 'dinner', menuMode: 'buffet' },
  },
  // Experiences
  { id: 'museum', category: 'experiences', type: 'ticketed', art: 'museum', startTime: '10:00' },
  { id: 'concert', category: 'experiences', type: 'ticketed', art: 'concert', startTime: '19:30' },
  { id: 'zoo', category: 'experiences', type: 'ticketed', art: 'zoo', startTime: '10:00' },
  {
    id: 'aquarium',
    category: 'experiences',
    type: 'ticketed',
    art: 'aquarium',
    startTime: '11:00',
  },
  {
    id: 'amusementPark',
    category: 'experiences',
    type: 'ticketed',
    art: 'ferris',
    startTime: '11:00',
  },
  { id: 'tickets', category: 'experiences', type: 'ticketed', art: 'ticket' },
  // Outdoors
  {
    id: 'birdwatching',
    category: 'outdoors',
    type: 'free_time',
    art: 'birdwatching',
    startTime: '07:00',
  },
  { id: 'hiking', category: 'outdoors', type: 'free_time', art: 'hiking', startTime: '09:30' },
  { id: 'beach', category: 'outdoors', type: 'free_time', art: 'beach', startTime: '13:00' },
  {
    id: 'kayaking',
    category: 'outdoors',
    type: 'ticketed',
    art: 'kayak',
    startTime: '10:00',
    participation: 'opt_in',
  },
  { id: 'walkingTour', category: 'outdoors', type: 'free_time', art: 'walk', startTime: '14:00' },
  { id: 'campfire', category: 'outdoors', type: 'custom', art: 'campfire', startTime: '20:00' },
  {
    id: 'northernLights',
    category: 'outdoors',
    type: 'custom',
    art: 'aurora',
    startTime: '21:00',
    participation: 'opt_in',
  },
  {
    id: 'freeTime',
    category: 'outdoors',
    type: 'free_time',
    art: 'binoculars',
    startTime: '14:00',
  },
  // Wellbeing
  { id: 'spa', category: 'wellbeing', type: 'ticketed', art: 'spa', startTime: '15:00' },
  {
    id: 'sauna',
    category: 'wellbeing',
    type: 'custom',
    art: 'sauna',
    startTime: '17:00',
    participation: 'opt_in',
  },
  // Together and information
  {
    id: 'welcome',
    category: 'together',
    type: 'briefing',
    art: 'megaphone',
    startTime: '09:00',
    config: { requireAck: false },
  },
  { id: 'safety', category: 'together', type: 'briefing', art: 'shield', startTime: '09:00' },
  { id: 'workshop', category: 'together', type: 'custom', art: 'workshop', startTime: '13:30' },
  { id: 'party', category: 'together', type: 'custom', art: 'party', startTime: '20:00' },
  { id: 'hotel', category: 'together', type: 'custom', art: 'hotel', startTime: '16:00' },
  { id: 'groupPhoto', category: 'together', type: 'custom', art: 'camera' },
  { id: 'shopping', category: 'together', type: 'free_time', art: 'shopping', startTime: '15:00' },
  { id: 'custom', category: 'together', type: 'custom', art: 'sparkles' },
] as const satisfies readonly StepKind[];

export type StepKindId = (typeof stepKinds)[number]['id'];

export function stepKind(id: string): StepKind | undefined {
  return (stepKinds as readonly StepKind[]).find((k) => k.id === id);
}
