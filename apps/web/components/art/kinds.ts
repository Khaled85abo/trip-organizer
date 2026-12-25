import type { MealKind, ModuleType, StepArt, TransportMode } from '@trip-organizer/shared';

/**
 * The illustrations' names and bubble tones, apart from the drawings, so
 * server components and shared code can use them (ModuleArt.tsx draws them).
 */
/** Every illustration, in gallery order. */
export const artKinds = [
  'meal',
  'bus',
  'train',
  'ferry',
  'sailboat',
  'plane',
  'car',
  'binoculars',
  'pin',
  'ticket',
  'shield',
  'sparkles',
  'camera',
  'folder',
  'people',
  'calendar',
  'chart',
  'store',
  'gear',
  'cloche',
  'check',
  'salad',
  'plate',
  'dessert',
  'coffee',
  'dinner',
  'grill',
  'zoo',
  'aquarium',
  'ferris',
  'museum',
  'concert',
  'spa',
  'sauna',
  'birdwatching',
  'hiking',
  'beach',
  'kayak',
  'campfire',
  'aurora',
  'walk',
  'megaphone',
  'workshop',
  'party',
  'hotel',
  'shopping',
  'care',
  'tram',
  'taxi',
  'bike',
  'cableCar',
  'picnic',
  'wine',
  'drinks',
  'theatre',
  'cinema',
  'castle',
  'bowling',
  'ski',
  'golf',
  'fishing',
  'sports',
  'plus',
  'chat',
] as const;
export type ArtKind = (typeof artKinds)[number];

/** The bubble colour behind each illustration. */
export type BubbleTone = 'sunset' | 'sky' | 'lavender' | 'mint' | 'rose' | 'sand' | 'violet';

const transportArt: Record<TransportMode, ArtKind> = {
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
  other: 'bus',
};

export function moduleArtKind(type: ModuleType, config?: Record<string, unknown>): ArtKind {
  switch (type) {
    case 'meal': {
      const kind = config?.mealKind as MealKind | undefined;
      return kind === 'breakfast' || kind === 'fika'
        ? 'coffee'
        : kind === 'dinner'
          ? 'dinner'
          : 'meal';
    }
    case 'transport':
      return transportArt[(config?.mode as TransportMode) ?? 'bus'] ?? 'bus';
    case 'free_time':
      return 'binoculars';
    case 'gathering':
      return 'pin';
    case 'ticketed':
      return 'ticket';
    case 'briefing':
      return 'shield';
    case 'custom':
      return 'sparkles';
  }
}

const tones: Record<ArtKind, BubbleTone> = {
  meal: 'sunset',
  bus: 'sky',
  train: 'sky',
  ferry: 'sky',
  sailboat: 'sky',
  plane: 'sky',
  car: 'sky',
  binoculars: 'lavender',
  pin: 'violet',
  ticket: 'rose',
  shield: 'mint',
  sparkles: 'sand',
  camera: 'rose',
  folder: 'sky',
  people: 'sunset',
  calendar: 'sky',
  chart: 'mint',
  store: 'sand',
  gear: 'lavender',
  cloche: 'sky',
  check: 'mint',
  salad: 'mint',
  plate: 'sunset',
  dessert: 'rose',
  coffee: 'sunset',
  dinner: 'rose',
  grill: 'sand',
  zoo: 'mint',
  aquarium: 'sky',
  ferris: 'violet',
  museum: 'lavender',
  concert: 'violet',
  spa: 'mint',
  sauna: 'sky',
  birdwatching: 'sky',
  hiking: 'mint',
  beach: 'sky',
  kayak: 'sky',
  campfire: 'sunset',
  aurora: 'lavender',
  walk: 'sand',
  megaphone: 'lavender',
  workshop: 'mint',
  party: 'rose',
  hotel: 'violet',
  shopping: 'rose',
  care: 'rose',
  tram: 'sky',
  taxi: 'sky',
  bike: 'mint',
  cableCar: 'sky',
  picnic: 'mint',
  wine: 'rose',
  drinks: 'violet',
  theatre: 'rose',
  cinema: 'lavender',
  castle: 'sky',
  bowling: 'violet',
  ski: 'sky',
  golf: 'mint',
  fishing: 'sky',
  sports: 'mint',
  plus: 'sunset',
  chat: 'sky',
};

/** The bubble colour for any illustration. */
export function artTone(kind: ArtKind): BubbleTone {
  return tones[kind];
}

export function moduleTone(type: ModuleType, config?: Record<string, unknown>): BubbleTone {
  return tones[moduleArtKind(type, config)];
}

/** An activity's look: the one the organizer picked in the step gallery, else its module's. */
export function activityArt(activity: {
  type: ModuleType;
  config?: Record<string, unknown>;
  art?: StepArt | null;
}): ArtKind {
  return activity.art ?? moduleArtKind(activity.type, activity.config);
}

export function activityTone(activity: Parameters<typeof activityArt>[0]): BubbleTone {
  return artTone(activityArt(activity));
}
