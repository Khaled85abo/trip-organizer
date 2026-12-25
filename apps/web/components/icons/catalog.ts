import type { BrandColorName } from '@trip-organizer/shared';

/**
 * The feature icon library (docs/05-design-system.md#icon-library): the 32
 * icons of the visual direction guide's catalogue
 * (design/travel_app_visual_direction_and_icon_design_guide.pdf), the app's
 * shared vocabulary, and the app's own additions in the same style, each
 * from its own file in design/icons (Old trips, 2026-12-16). Glossy 3D
 * objects on a frosted medallion, for features and statuses in lists,
 * settings, notifications and empty states, at
 * 24–64 px. Flat UI glyphs (Lucide) stay for controls and the tab bar;
 * illustrations of trip steps stay in components/art.
 *
 * Add an icon only when a new feature genuinely needs its own symbol; reuse
 * one with a state (completed, attention, …) before drawing another.
 */

/** The guide's vocabulary groups (section 2). */
export const appIconGroups = ['navigation', 'account', 'dining', 'utilities'] as const;
export type AppIconGroup = (typeof appIconGroups)[number];

/**
 * The one-shot motion the guide gives an icon (section 4), played when its
 * state changes, never on arrival and never in a loop:
 * pulse (a map pin highlighted), lift (the lunch step becomes active), nudge
 * (a travel option chosen), wiggle (a new alert), pop (a favourite saved),
 * reveal (a confirmation's check).
 */
export type AppIconCue = 'pulse' | 'lift' | 'nudge' | 'wiggle' | 'pop' | 'reveal';

/**
 * Live icons: each icon's own idle motion, so screens feel alive and the eye
 * finds what matters (styles/app-icons.css). The bell swings, the heart
 * beats, the bus drives off and back, the gear turns, the camera flashes, the
 * QR code gets scanned, the trophy gleams. A motion takes about a second and
 * then the icon rests for a few, at its own moment (instances are staggered),
 * only while it is on screen; under reduced motion the icon stays still.
 * Hovering or pressing the icon's row plays it once at once.
 */
export const appIconMotions = [
  'hop',
  'float',
  'lift',
  'wobble',
  'drive',
  'sway',
  'tick',
  'swing',
  'turn',
  'nod',
  'beat',
  'orbit',
  'glide',
  'shine',
  'scan',
  'ping',
  'flash',
] as const;
export type AppIconMotion = (typeof appIconMotions)[number];

export interface AppIconSpec {
  /** File and API name: lowercase kebab-case, as the guide's naming convention asks. */
  name: string;
  /** The guide's label (English), for the gallery. Screens label icons in their own words. */
  title: string;
  group: AppIconGroup;
  /** The brand colour of its halo when active. */
  tint: BrandColorName;
  cue?: AppIconCue;
  /** Its live idle motion. */
  idle: AppIconMotion;
  /** Row and column in the guide's catalogue image, for scripts/build-icon-library.ts. */
  cell?: readonly [row: number, column: number];
  /**
   * Instead of a cell: the app's own addition, an object on a white background
   * in design/icons, which the script cuts out and sets on a medallion.
   */
  source?: string;
}

export const appIcons = [
  {
    name: 'my-trip',
    title: 'My Trip',
    group: 'navigation',
    tint: 'ocean',
    idle: 'hop',
    cell: [0, 0],
  },
  {
    name: 'map',
    title: 'Map',
    group: 'navigation',
    tint: 'ocean',
    cue: 'pulse',
    idle: 'float',
    cell: [0, 1],
  },
  {
    name: 'restaurant',
    title: 'Restaurant',
    group: 'navigation',
    tint: 'orange',
    cue: 'lift',
    idle: 'lift',
    cell: [0, 2],
  },
  {
    name: 'activities',
    title: 'Activities & Free Time',
    group: 'navigation',
    tint: 'lavender',
    idle: 'wobble',
    cell: [0, 3],
  },
  {
    name: 'transport',
    title: 'Transport',
    group: 'navigation',
    tint: 'ocean',
    cue: 'nudge',
    idle: 'drive',
    cell: [0, 4],
  },
  {
    name: 'directions',
    title: 'Directions',
    group: 'navigation',
    tint: 'orange',
    idle: 'sway',
    cell: [0, 5],
  },
  {
    name: 'schedule',
    title: 'Schedule',
    group: 'navigation',
    tint: 'ocean',
    idle: 'tick',
    cell: [0, 6],
  },
  {
    name: 'notifications',
    title: 'Notifications',
    group: 'navigation',
    tint: 'sunshine',
    cue: 'wiggle',
    idle: 'swing',
    cell: [0, 7],
  },
  {
    name: 'settings',
    title: 'Settings',
    group: 'account',
    tint: 'ocean',
    idle: 'turn',
    cell: [1, 0],
  },
  { name: 'profile', title: 'Profile', group: 'account', tint: 'ocean', idle: 'nod', cell: [1, 1] },
  {
    name: 'favorites',
    title: 'Favorites',
    group: 'account',
    tint: 'orange',
    cue: 'pop',
    idle: 'beat',
    cell: [1, 2],
  },
  {
    name: 'rewards',
    title: 'Rewards',
    group: 'account',
    tint: 'sunshine',
    cue: 'pop',
    idle: 'shine',
    cell: [1, 3],
  },
  { name: 'safety', title: 'Safety', group: 'account', tint: 'green', idle: 'shine', cell: [1, 4] },
  {
    name: 'travel-info',
    title: 'Travel Info',
    group: 'account',
    tint: 'ocean',
    idle: 'orbit',
    cell: [1, 5],
  },
  { name: 'support', title: 'Support', group: 'account', tint: 'ocean', idle: 'hop', cell: [1, 6] },
  { name: 'help', title: 'Help', group: 'account', tint: 'lavender', idle: 'wobble', cell: [1, 7] },
  {
    name: 'dietary-preferences',
    title: 'Dietary Preferences',
    group: 'dining',
    tint: 'green',
    idle: 'sway',
    cell: [2, 0],
  },
  {
    name: 'allergies',
    title: 'Allergies',
    group: 'dining',
    tint: 'orange',
    idle: 'float',
    cell: [2, 1],
  },
  {
    name: 'menu',
    title: 'Menu',
    group: 'dining',
    tint: 'lavender',
    cue: 'lift',
    idle: 'lift',
    cell: [2, 2],
  },
  {
    name: 'table-number',
    title: 'Table Number',
    group: 'dining',
    tint: 'orange',
    idle: 'float',
    cell: [2, 3],
  },
  {
    name: 'qr-scanner',
    title: 'QR Scanner',
    group: 'utilities',
    tint: 'ocean',
    idle: 'scan',
    cell: [2, 4],
  },
  {
    name: 'boarding-pass',
    title: 'Boarding Pass',
    group: 'utilities',
    tint: 'ocean',
    cue: 'nudge',
    idle: 'glide',
    cell: [2, 5],
  },
  {
    name: 'baggage',
    title: 'Baggage',
    group: 'utilities',
    tint: 'orange',
    idle: 'drive',
    cell: [2, 6],
  },
  { name: 'wifi', title: 'Wi-Fi', group: 'utilities', tint: 'ocean', idle: 'ping', cell: [2, 7] },
  {
    name: 'battery',
    title: 'Battery',
    group: 'utilities',
    tint: 'green',
    idle: 'shine',
    cell: [3, 0],
  },
  {
    name: 'weather',
    title: 'Weather',
    group: 'utilities',
    tint: 'sunshine',
    idle: 'float',
    cell: [3, 1],
  },
  {
    name: 'photos',
    title: 'Photos',
    group: 'utilities',
    tint: 'ocean',
    idle: 'flash',
    cell: [3, 2],
  },
  {
    name: 'payment',
    title: 'Payment',
    group: 'utilities',
    tint: 'orange',
    idle: 'hop',
    cell: [3, 3],
  },
  {
    name: 'trip-route',
    title: 'Trip Route',
    group: 'utilities',
    tint: 'ocean',
    cue: 'pulse',
    idle: 'ping',
    cell: [3, 4],
  },
  {
    name: 'explore',
    title: 'Explore',
    group: 'utilities',
    tint: 'ocean',
    idle: 'wobble',
    cell: [3, 5],
  },
  {
    name: 'achievements',
    title: 'Achievements',
    group: 'utilities',
    tint: 'sunshine',
    cue: 'pop',
    idle: 'shine',
    cell: [3, 6],
  },
  {
    name: 'confirmed',
    title: 'Confirmed',
    group: 'utilities',
    tint: 'green',
    cue: 'reveal',
    idle: 'beat',
    cell: [3, 7],
  },
  // The app's own additions (2026-12-16): Old trips, the bottom bar's tab outside trips.
  {
    name: 'old-trips',
    title: 'Old Trips',
    group: 'navigation',
    tint: 'ocean',
    idle: 'nod',
    source: 'design/icons/old-trips.png',
  },
] as const satisfies readonly AppIconSpec[];

export type AppIconName = (typeof appIcons)[number]['name'];

const byName = new Map<string, AppIconSpec>(appIcons.map((icon) => [icon.name, icon]));

export function appIconSpec(name: AppIconName): AppIconSpec {
  return byName.get(name)!;
}

export function isAppIconName(value: unknown): value is AppIconName {
  return typeof value === 'string' && byName.has(value);
}

/** Where the icon's files are served (public/app-icons): 192 px, and 96 px for small sizes. */
export const APP_ICON_DIR = '/app-icons';
export const appIconSources = (name: AppIconName) => ({
  large: `${APP_ICON_DIR}/${name}.webp`,
  small: `${APP_ICON_DIR}/${name}-96.webp`,
});

/**
 * The medallion's share of the image: the files leave room around it for
 * what pokes out (the bus's nose, the bell's rays), so the image is drawn this
 * much larger than the medallion box it sits in.
 */
export const APP_ICON_MEDALLION_SHARE = 148 / 196;
