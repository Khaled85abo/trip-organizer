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
  'tram',
  'ferry',
  'sailboat',
  'plane',
  'car',
  'taxi',
  'bike',
  'cableCar',
  'meal',
  'coffee',
  'dinner',
  'grill',
  'picnic',
  'salad',
  'dessert',
  'cloche',
  'wine',
  'drinks',
  'store',
  'ticket',
  'museum',
  'castle',
  'theatre',
  'concert',
  'cinema',
  'zoo',
  'aquarium',
  'ferris',
  'bowling',
  'binoculars',
  'birdwatching',
  'hiking',
  'beach',
  'kayak',
  'walk',
  'campfire',
  'aurora',
  'ski',
  'golf',
  'fishing',
  'sports',
  'spa',
  'sauna',
  'shield',
  'megaphone',
  'workshop',
  'chart',
  'people',
  'party',
  'hotel',
  'check',
  'care',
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
  'sights',
  'experiences',
  'active',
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
  {
    id: 'airportTransfer',
    category: 'travel',
    type: 'transport',
    art: 'bus',
    config: { mode: 'coach' },
  },
  { id: 'train', category: 'travel', type: 'transport', art: 'train', config: { mode: 'train' } },
  {
    id: 'nightTrain',
    category: 'travel',
    type: 'transport',
    art: 'train',
    startTime: '21:00',
    config: { mode: 'train' },
  },
  { id: 'tram', category: 'travel', type: 'transport', art: 'tram', config: { mode: 'tram' } },
  { id: 'metro', category: 'travel', type: 'transport', art: 'train', config: { mode: 'metro' } },
  { id: 'ferry', category: 'travel', type: 'transport', art: 'ferry', config: { mode: 'ferry' } },
  {
    id: 'cruise',
    category: 'travel',
    type: 'transport',
    art: 'ferry',
    startTime: '17:00',
    config: { mode: 'ferry' },
  },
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
  { id: 'rentalCar', category: 'travel', type: 'transport', art: 'car', config: { mode: 'car' } },
  { id: 'taxi', category: 'travel', type: 'transport', art: 'taxi', config: { mode: 'taxi' } },
  { id: 'bikeRide', category: 'travel', type: 'transport', art: 'bike', config: { mode: 'bike' } },
  { id: 'onFoot', category: 'travel', type: 'transport', art: 'walk', config: { mode: 'walk' } },
  {
    id: 'cableCar',
    category: 'travel',
    type: 'transport',
    art: 'cableCar',
    config: { mode: 'cableCar' },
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
    id: 'brunch',
    category: 'food',
    type: 'meal',
    art: 'coffee',
    startTime: '10:30',
    config: { mealKind: 'other', menuMode: 'buffet' },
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
    id: 'packedLunch',
    category: 'food',
    type: 'meal',
    art: 'salad',
    startTime: '11:30',
    config: { mealKind: 'lunch', menuMode: 'choose' },
  },
  {
    id: 'picnic',
    category: 'food',
    type: 'meal',
    art: 'picnic',
    startTime: '12:30',
    config: { mealKind: 'lunch', menuMode: 'set' },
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
    id: 'iceCream',
    category: 'food',
    type: 'meal',
    art: 'dessert',
    startTime: '15:30',
    config: { mealKind: 'other', menuMode: 'choose' },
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
    id: 'galaDinner',
    category: 'food',
    type: 'meal',
    art: 'cloche',
    startTime: '19:30',
    config: { mealKind: 'dinner', menuMode: 'choose', askDrinks: true },
  },
  {
    id: 'barbecue',
    category: 'food',
    type: 'meal',
    art: 'grill',
    startTime: '18:00',
    config: { mealKind: 'dinner', menuMode: 'buffet' },
  },
  { id: 'foodMarket', category: 'food', type: 'free_time', art: 'store', startTime: '12:00' },
  {
    id: 'wineTasting',
    category: 'food',
    type: 'ticketed',
    art: 'wine',
    startTime: '17:00',
    participation: 'opt_in',
  },
  {
    id: 'afterWork',
    category: 'food',
    type: 'custom',
    art: 'drinks',
    startTime: '17:30',
    participation: 'opt_in',
  },
  // Sights and culture
  { id: 'museum', category: 'sights', type: 'ticketed', art: 'museum', startTime: '10:00' },
  { id: 'gallery', category: 'sights', type: 'ticketed', art: 'museum', startTime: '11:00' },
  { id: 'castle', category: 'sights', type: 'ticketed', art: 'castle', startTime: '11:00' },
  { id: 'sightseeing', category: 'sights', type: 'custom', art: 'camera', startTime: '10:00' },
  { id: 'theatre', category: 'sights', type: 'ticketed', art: 'theatre', startTime: '19:00' },
  { id: 'concert', category: 'sights', type: 'ticketed', art: 'concert', startTime: '19:30' },
  { id: 'festival', category: 'sights', type: 'ticketed', art: 'concert', startTime: '14:00' },
  // Fun and experiences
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
  { id: 'cinema', category: 'experiences', type: 'ticketed', art: 'cinema', startTime: '19:00' },
  { id: 'bowling', category: 'experiences', type: 'ticketed', art: 'bowling', startTime: '18:00' },
  {
    id: 'escapeRoom',
    category: 'experiences',
    type: 'ticketed',
    art: 'workshop',
    startTime: '15:00',
  },
  {
    id: 'cookingClass',
    category: 'experiences',
    type: 'ticketed',
    art: 'grill',
    startTime: '16:00',
  },
  {
    id: 'sportsMatch',
    category: 'experiences',
    type: 'ticketed',
    art: 'sports',
    startTime: '19:00',
  },
  {
    id: 'karaoke',
    category: 'experiences',
    type: 'custom',
    art: 'concert',
    startTime: '21:00',
    participation: 'opt_in',
  },
  { id: 'quizNight', category: 'experiences', type: 'custom', art: 'party', startTime: '20:00' },
  { id: 'tickets', category: 'experiences', type: 'ticketed', art: 'ticket' },
  // Sport and active
  {
    id: 'kayaking',
    category: 'active',
    type: 'ticketed',
    art: 'kayak',
    startTime: '10:00',
    participation: 'opt_in',
  },
  { id: 'skiing', category: 'active', type: 'ticketed', art: 'ski', startTime: '09:00' },
  { id: 'cyclingTour', category: 'active', type: 'ticketed', art: 'bike', startTime: '10:00' },
  {
    id: 'golf',
    category: 'active',
    type: 'ticketed',
    art: 'golf',
    startTime: '09:00',
    participation: 'opt_in',
  },
  {
    id: 'fishing',
    category: 'active',
    type: 'ticketed',
    art: 'fishing',
    startTime: '07:00',
    participation: 'opt_in',
  },
  {
    id: 'climbing',
    category: 'active',
    type: 'ticketed',
    art: 'hiking',
    startTime: '10:00',
    participation: 'opt_in',
  },
  { id: 'swimming', category: 'active', type: 'free_time', art: 'beach', startTime: '16:00' },
  { id: 'teamGames', category: 'active', type: 'custom', art: 'sports', startTime: '15:00' },
  {
    id: 'morningRun',
    category: 'active',
    type: 'custom',
    art: 'walk',
    startTime: '07:00',
    participation: 'opt_in',
  },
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
  { id: 'walkingTour', category: 'outdoors', type: 'free_time', art: 'walk', startTime: '14:00' },
  {
    id: 'wildlifeSafari',
    category: 'outdoors',
    type: 'ticketed',
    art: 'binoculars',
    startTime: '18:00',
  },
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
  {
    id: 'massage',
    category: 'wellbeing',
    type: 'ticketed',
    art: 'spa',
    startTime: '14:00',
    participation: 'opt_in',
  },
  {
    id: 'yoga',
    category: 'wellbeing',
    type: 'custom',
    art: 'spa',
    startTime: '07:30',
    participation: 'opt_in',
  },
  { id: 'rest', category: 'wellbeing', type: 'free_time', art: 'hotel', startTime: '14:00' },
  // Together and information
  {
    id: 'welcome',
    category: 'together',
    type: 'briefing',
    art: 'megaphone',
    startTime: '09:00',
    config: { requireAck: false },
  },
  {
    id: 'registration',
    category: 'together',
    type: 'gathering',
    art: 'check',
    startTime: '08:30',
  },
  { id: 'safety', category: 'together', type: 'briefing', art: 'shield', startTime: '09:00' },
  { id: 'meeting', category: 'together', type: 'custom', art: 'chart', startTime: '09:00' },
  { id: 'workshop', category: 'together', type: 'custom', art: 'workshop', startTime: '13:30' },
  { id: 'teamBuilding', category: 'together', type: 'custom', art: 'people', startTime: '14:00' },
  { id: 'party', category: 'together', type: 'custom', art: 'party', startTime: '20:00' },
  { id: 'hotel', category: 'together', type: 'custom', art: 'hotel', startTime: '16:00' },
  { id: 'checkOut', category: 'together', type: 'custom', art: 'hotel', startTime: '10:00' },
  { id: 'groupPhoto', category: 'together', type: 'custom', art: 'camera' },
  { id: 'shopping', category: 'together', type: 'free_time', art: 'shopping', startTime: '15:00' },
  {
    id: 'farewell',
    category: 'together',
    type: 'briefing',
    art: 'care',
    startTime: '15:00',
    config: { requireAck: false },
  },
  { id: 'custom', category: 'together', type: 'custom', art: 'sparkles' },
] as const satisfies readonly StepKind[];

export type StepKindId = (typeof stepKinds)[number]['id'];

export function stepKind(id: string): StepKind | undefined {
  return (stepKinds as readonly StepKind[]).find((k) => k.id === id);
}

const transportLooks: Record<string, StepArt> = {
  bus: 'bus',
  coach: 'bus',
  train: 'train',
  ferry: 'ferry',
  boat: 'sailboat',
  flight: 'plane',
  car: 'car',
  tram: 'tram',
  metro: 'train',
  taxi: 'taxi',
  bike: 'bike',
  walk: 'walk',
  cableCar: 'cableCar',
};

/**
 * A step's look when the organizer picked none: its module's own, as the web
 * app's art draws it (apps/web/components/art/kinds.ts, `moduleArtKind`).
 * For the server, which keeps a step's look on its passport stamp.
 */
export function moduleArtKindOf(type: unknown, config?: unknown): StepArt {
  const c = (config ?? {}) as { mealKind?: string; mode?: string };
  switch (type) {
    case 'meal':
      return c.mealKind === 'breakfast' || c.mealKind === 'fika'
        ? 'coffee'
        : c.mealKind === 'dinner'
          ? 'dinner'
          : 'meal';
    case 'transport':
      return transportLooks[c.mode ?? 'bus'] ?? 'bus';
    case 'free_time':
      return 'binoculars';
    case 'gathering':
      return 'pin';
    case 'ticketed':
      return 'ticket';
    case 'briefing':
      return 'shield';
    default:
      return 'sparkles';
  }
}
