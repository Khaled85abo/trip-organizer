import type { words } from '../guide/words';

/**
 * The guide's live screens (docs/plans/guide-live-screens.md): what each one
 * shows. The page in the guide's frame (`app/[locale]/guide-screen/<view>/<id>`)
 * and the recorder (`e2e/guide/record.spec.ts`) both follow this list, so the
 * guide opens a screen exactly as it was recorded.
 *
 * A new screen is an entry here and, once: `npm run guide:seed && npm run guide:record`.
 */

/** Something the screen says: a key of the app's messages, or a text of the demo trip. */
export type Say =
  | string
  | { key: string; values: Record<string, Say | number> }
  | { word: keyof typeof words }
  /** The same in every language: a name, a date. */
  | { plain: string };

/**
 * A part of the screen, found by what it says, so that it is found in every
 * language. The first one that can be seen counts.
 */
export type Target = (
  | { text: Say }
  /** A button, link or tab by its name, or the start of it. */
  | { button: Say }
  /** A field by its label. */
  | { field: Say }
  | { css: string }
) & {
  /** Only in the open dialog. */
  dialog?: true;
};

/** What the persona does before the guide shows the screen. */
export type Step =
  | { tap: Target }
  | { fill: Target; with: Say }
  /** Wait for something that comes a little later. */
  | { see: Target }
  /** The connection goes away. */
  | { offline: true };

/** The app's pages that live screens use: each has one page file under `guide-screen`. */
export type View =
  | 'activity'
  | 'allergy-card'
  | 'at-home'
  | 'book'
  | 'capsule'
  | 'chat'
  | 'chat-group'
  | 'dashboard'
  | 'email'
  | 'emergency'
  | 'facilities'
  | 'find'
  | 'follow'
  | 'footprint'
  | 'good-to-know'
  | 'invite'
  | 'journey'
  | 'map'
  | 'new-trip'
  | 'notification-settings'
  | 'our-map'
  | 'packing'
  | 'partner'
  | 'partners'
  | 'passport'
  | 'people'
  | 'photos'
  | 'plan'
  | 'prayer'
  | 'profile'
  | 'receipts'
  | 'roll-call'
  | 'safety'
  | 'screens'
  | 'see-as'
  | 'settings'
  | 'soundtrack'
  | 'tags'
  | 'today'
  | 'todo'
  | 'trips'
  | 'venue'
  | 'venues'
  | 'welcome'
  | 'wishes';

export interface LiveScreen {
  view: View;
  /** Where the guide shows it. */
  for: string;
  /** The persona looking at it; signed out when omitted. */
  as?: 'ahmed' | 'sara' | 'jonas';
  /** A phone when omitted. */
  device?: 'desktop';
  /** The story's moment: where the clock stands, in Stockholm. */
  at: string;
  /** The address in the app, without the language; `{lunch}` is that step's id. */
  path: string;
  /** Where the phone is. */
  place?: { lat: number; lng: number };
  /** Which way the phone faces, in degrees from north. */
  facing?: number;
  /** The organizer's planner: the journey unless given. */
  planner?: 'list';
  /** What this phone remembers, by its key in the browser's storage (`lib/storage/local.ts`). */
  phone?: Record<string, string>;
  open?: Step[];
  /** Scrolls until this is so far from the top, or in the middle. */
  scroll?: { to: Target; top: number | 'middle' };
  /** The parts a topic can number (`<Spot at="…">`). */
  parts?: Record<string, Target>;
}

/** The trip runs Friday 11 and Saturday 12 June 2027 (scripts/seed-guide.ts). */
const PLANNING = '2027-05-03T10:00:00+02:00';
const WEEK_BEFORE = '2027-06-03T10:00:00+02:00';
const TRIP_MORNING = '2027-06-11T08:42:00+02:00';
const LOST = '2027-06-11T16:10:00+02:00';
/** Before six: from then on My Trip also asks for the day's line, which a screen of the real clock cannot record. */
const STORM = '2027-06-11T17:40:00+02:00';
const DAY_TWO = '2027-06-12T13:30:00+02:00';
const MONTHS_LATER = '2027-12-08T19:00:00+01:00';

/** Where Ahmed gets lost: the forest path south-west of the harbour. */
const FOREST_PATH = { lat: 59.2836, lng: 18.9047 };
const HARBOUR = { lat: 59.2879, lng: 18.9106 };

const text = (say: Say): Target => ({ text: say });
const button = (say: Say): Target => ({ button: say });
const word = (key: keyof typeof words) => ({ word: key });

const list = {
  // ── Joining ──────────────────────────────────────────────────────────────
  'invite-email': {
    view: 'email',
    for: 'member/join',
    at: WEEK_BEFORE,
    path: '/invitation',
    parts: { join: { css: 'a[href]' } },
  },
  'sign-in-code': {
    view: 'invite',
    for: 'member/join',
    at: WEEK_BEFORE,
    path: '/invite/{invitation}',
    open: [
      { tap: button('invite.join') },
      // The page knows the invited address only masked: the invitee types it.
      { fill: { field: 'signIn.email' }, with: { plain: 'nora@kickoff.test' } },
      { tap: button('signIn.sendCode') },
      { fill: { field: 'signIn.code' }, with: { plain: '482' } },
    ],
    parts: { code: { field: 'signIn.code' } },
  },
  'trip-list': {
    view: 'trips',
    for: 'member/join',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips',
    parts: { trip: text(word('tripTitle')) },
  },

  // ── Needs ────────────────────────────────────────────────────────────────
  consent: {
    view: 'welcome',
    for: 'member/needs',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/welcome?again=1',
    scroll: { to: text('consent.shareTitle'), top: 90 },
    parts: { organizers: text('consent.organizers'), partners: text('consent.partners') },
  },
  'profile-allergy': {
    view: 'profile',
    for: 'member/needs',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/profile',
    scroll: { to: { css: '#allergies-heading' }, top: 90 },
    parts: {
      gluten: text('allergens.codes.cereals_gluten'),
      severe: text('allergens.severity.severe'),
    },
  },

  // ── Before the trip ──────────────────────────────────────────────────────
  todo: {
    view: 'todo',
    for: 'member/todos',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/todo',
    parts: { ring: { css: 'svg:has(circle + circle)' }, shirt: text(word('shirt')) },
  },
  'journey-week-before': {
    view: 'journey',
    for: 'member/todos',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}',
    open: [{ see: { css: 'button.weather-badge:not([aria-disabled])' } }],
  },
  'dish-picker': {
    view: 'activity',
    for: 'member/meals',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/activity/{lunch}',
    open: [{ tap: button('meal.filterSuits') }],
    scroll: { to: button('meal.filterSuits'), top: 150 },
    parts: { suits: button('meal.filterSuits') },
  },
  'travel-options': {
    view: 'activity',
    for: 'member/travel',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/activity/{boat}',
    scroll: { to: text('travel.ways.group'), top: 200 },
    parts: {
      group: text('travel.ways.group'),
      rideshare: text('travel.ways.rideshare'),
      own: text('travel.ways.own'),
    },
  },
  'dish-conflict': {
    view: 'activity',
    for: 'member/meals',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/activity/{lunch}',
    open: [{ tap: button('meal.change') }],
    scroll: { to: text(word('soup')), top: 260 },
    parts: {
      conflict: text({
        key: 'meal.allergenConflict',
        values: {
          allergen: 'allergens.codes.cereals_gluten',
          severity: 'allergens.severity.severe',
        },
      }),
    },
  },
  packing: {
    view: 'packing',
    for: 'member/packing',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/packing',
  },

  // ── The app at a glance ──────────────────────────────────────────────────
  'settings-sheet': {
    view: 'journey',
    for: 'member/around',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}',
    open: [{ tap: button('nav.settings') }, { see: { css: '[role=dialog]' } }],
    parts: {
      profile: { text: { plain: 'Ahmed Haddad' }, dialog: true },
      trip: { text: 'nav.thisTrip', dialog: true },
    },
  },
  'notification-settings': {
    view: 'notification-settings',
    for: 'member/notifications',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/profile/notifications',
    scroll: { to: text('notificationSettings.groups.title'), top: 90 },
  },
  notifications: {
    view: 'todo',
    for: 'member/notifications',
    as: 'ahmed',
    at: '2027-06-05T10:00:00+02:00',
    path: '/trips/{trip}/todo',
    open: [{ tap: button('notifications.label') }, { see: text('notifications.markAllRead') }],
  },

  'change-confirm': {
    view: 'activity',
    for: 'member/todos',
    as: 'ahmed',
    at: '2027-06-10T19:00:00+02:00',
    path: '/trips/{trip}/activity/{boatHome}',
    open: [{ see: text('actions.change.was') }],
    scroll: { to: text('actions.change.was'), top: 240 },
    parts: { was: { css: 'main li s' }, now: { css: 'main li s ~ strong' } },
  },

  // ── The day itself ───────────────────────────────────────────────────────
  'day-card': {
    view: 'journey',
    for: 'member/my-trip',
    as: 'ahmed',
    at: '2027-06-10T19:00:00+02:00',
    path: '/trips/{trip}',
    open: [
      { see: text('dayCard.eveningEyebrow') },
      { see: { css: 'button.weather-badge:not([aria-disabled])' } },
    ],
  },
  'journey-morning': {
    view: 'journey',
    for: 'member/my-trip',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}',
    open: [{ see: { css: 'button.weather-badge:not([aria-disabled])' } }],
    parts: {
      badge: { css: '.weather-badge' },
      tabs: text({ key: 'journey.dayShort', values: { n: 2 } }),
    },
  },
  'weather-hours': {
    view: 'journey',
    for: 'member/my-trip',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}',
    open: [
      { tap: { css: 'button.weather-badge:not([aria-disabled])' } },
      { see: { css: '[role=dialog]' } },
    ],
  },
  'sit-out': {
    view: 'activity',
    for: 'member/my-trip',
    as: 'ahmed',
    at: '2027-06-11T14:20:00+02:00',
    path: '/trips/{trip}/activity/{freeTime}',
    open: [{ tap: button('sitOut.link') }, { see: { text: 'sitOut.reasonLabel', dialog: true } }],
  },
  'simple-view': {
    view: 'journey',
    for: 'member/my-trip',
    as: 'ahmed',
    at: '2027-06-11T09:30:00+02:00',
    path: '/trips/{trip}',
    // Chosen in Settings: opening them here would keep their icons for reading without signal.
    phone: { to_simple: '1' },
    open: [{ see: button('simple.showAll') }],
  },
  'today-picture': {
    view: 'today',
    for: 'member/my-trip',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}/today',
    open: [{ see: button('todayPicture.save') }],
  },
  'map-morning': {
    view: 'map',
    for: 'member/my-trip',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}/map',
    open: [{ see: text('map.directions') }, { see: { css: '.maplibregl-marker' } }],
    parts: {
      directions: text('map.directions'),
      locate: button('map.locate'),
      help: button('help.ask'),
    },
  },
  'find-compass': {
    view: 'find',
    for: 'member/map',
    as: 'ahmed',
    at: '2027-06-11T08:20:00+02:00',
    path: '/trips/{trip}/find',
    // Ten minutes' walk from the meeting point, by the Royal Opera, facing north-east.
    place: { lat: 59.3297, lng: 18.0704 },
    facing: 45,
    open: [{ tap: button('find.start') }],
    scroll: { to: button('find.compass'), top: 90 },
  },
  beacon: {
    view: 'find',
    for: 'group-guide/group',
    as: 'jonas',
    at: TRIP_MORNING,
    path: '/trips/{trip}/find',
    open: [{ tap: button('find.beacon') }, { tap: button('find.beaconStart') }],
  },
  'offline-notice': {
    view: 'journey',
    for: 'member/offline',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}',
    open: [
      { see: { css: 'button.weather-badge:not([aria-disabled])' } },
      { offline: true },
      { see: text('connection.offlineTitle') },
    ],
  },
  'allergy-card': {
    view: 'allergy-card',
    for: 'member/allergy-card',
    as: 'ahmed',
    at: TRIP_MORNING,
    path: '/trips/{trip}/allergy-card',
  },
  'meal-check': {
    view: 'activity',
    for: 'member/allergy-card',
    as: 'ahmed',
    at: '2027-06-11T14:10:00+02:00',
    path: '/trips/{trip}/activity/{lunch}',
    scroll: { to: text('mealCheck.question'), top: 260 },
  },
  pods: {
    view: 'activity',
    for: 'member/free-time',
    as: 'ahmed',
    at: '2027-06-11T14:20:00+02:00',
    path: '/trips/{trip}/activity/{freeTime}',
    scroll: { to: text('pods.title'), top: 120 },
    parts: { join: button('pods.join') },
  },

  // ── Chat ─────────────────────────────────────────────────────────────────
  'chat-hub': {
    view: 'chat',
    for: 'member/chat',
    as: 'ahmed',
    at: '2027-06-08T11:20:00+02:00',
    path: '/trips/{trip}/chat',
    parts: { group: text('chat.group.title'), organizers: text('chat.organizers.title') },
  },
  'chat-group': {
    view: 'chat-group',
    for: 'member/chat',
    as: 'ahmed',
    at: '2027-06-08T11:20:00+02:00',
    path: '/trips/{trip}/chat/group',
    open: [{ see: text(word('chatQuestion')) }],
  },
  'chat-organizer': {
    view: 'chat',
    for: 'organizer/chat',
    as: 'sara',
    device: 'desktop',
    at: '2027-06-08T11:20:00+02:00',
    path: '/trips/{trip}/chat',
  },

  // ── Help and safety ──────────────────────────────────────────────────────
  'help-sheet': {
    view: 'map',
    for: 'member/help',
    as: 'ahmed',
    at: LOST,
    place: FOREST_PATH,
    path: '/trips/{trip}/map',
    open: [
      { see: { css: '.maplibregl-marker' } },
      { tap: button('help.ask') },
      { tap: { text: 'help.kinds.lost', dialog: true } },
    ],
  },
  'help-sharing': {
    view: 'map',
    for: 'member/help',
    as: 'ahmed',
    at: LOST,
    place: FOREST_PATH,
    path: '/trips/{trip}/map',
    open: [{ see: button('help.stop') }, { see: { css: '.maplibregl-marker' } }],
    parts: { bar: button('help.stop') },
  },
  'guide-map-help': {
    view: 'map',
    for: 'group-guide/help',
    as: 'jonas',
    at: LOST,
    place: HARBOUR,
    path: '/trips/{trip}/map',
    open: [
      { see: { css: '.maplibregl-marker' } },
      { tap: text({ key: 'help.requests', values: { count: 1 } }) },
      { see: text('help.sorted') },
    ],
    parts: { show: text('help.showOnMap'), sorted: text('help.sorted') },
  },
  emergency: {
    view: 'emergency',
    for: 'member/help',
    as: 'ahmed',
    at: LOST,
    path: '/trips/{trip}/emergency',
  },
  'safety-question': {
    view: 'journey',
    for: 'member/safety',
    as: 'ahmed',
    at: STORM,
    path: '/trips/{trip}',
    // Recorded at today's time, when there is no time capsule to ask the server about.
    phone: { 'to_capsule:guideTrip': 'dismissed' },
    open: [{ see: text('safety.question') }],
  },
  'safety-list': {
    view: 'safety',
    for: 'organizer/safety',
    as: 'sara',
    device: 'desktop',
    at: STORM,
    path: '/trips/{trip}/safety',
  },

  // ── Afterwards ───────────────────────────────────────────────────────────
  passport: {
    view: 'passport',
    for: 'member/passport',
    as: 'ahmed',
    at: DAY_TWO,
    path: '/trips/{trip}/passport',
  },
  postcard: {
    view: 'activity',
    for: 'member/passport',
    as: 'ahmed',
    at: DAY_TWO,
    path: '/trips/{trip}/activity/{freeTime}',
    open: [
      { tap: button('postcards.send') },
      { fill: { field: 'postcards.messageLabel', dialog: true }, with: word('postcardMessage') },
    ],
  },
  'memories-trip': {
    view: 'journey',
    for: 'member/photos',
    as: 'ahmed',
    at: MONTHS_LATER,
    path: '/trips/{trip}',
    open: [
      { see: text('memories.archivedTitle') },
      { see: { css: 'button.weather-badge:not([aria-disabled])' } },
    ],
  },
  photos: {
    view: 'photos',
    for: 'member/photos',
    as: 'ahmed',
    at: MONTHS_LATER,
    path: '/trips/{trip}/photos',
  },

  // ── Organizers ───────────────────────────────────────────────────────────
  'wizard-basics': {
    view: 'new-trip',
    for: 'organizer/start',
    as: 'sara',
    device: 'desktop',
    at: PLANNING,
    path: '/trips/new',
    open: [
      { fill: { field: 'wizard.fields.title' }, with: word('tripTitle') },
      { fill: { field: 'wizard.fields.startDate' }, with: { plain: '2027-06-11' } },
      { fill: { field: 'wizard.fields.endDate' }, with: { plain: '2027-06-12' } },
      { fill: { field: 'wizard.fields.destination' }, with: { plain: 'Sandhamn' } },
    ],
  },
  'wizard-theme': {
    view: 'new-trip',
    for: 'organizer/start',
    as: 'sara',
    device: 'desktop',
    at: PLANNING,
    path: '/trips/new',
    open: [
      { fill: { field: 'wizard.fields.title' }, with: word('tripTitle') },
      { fill: { field: 'wizard.fields.startDate' }, with: { plain: '2027-06-11' } },
      { fill: { field: 'wizard.fields.endDate' }, with: { plain: '2027-06-12' } },
      { fill: { field: 'wizard.fields.destination' }, with: { plain: 'Sandhamn' } },
      { tap: button('common.next') },
      { see: text('wizard.theme.body') },
    ],
    scroll: { to: text('wizard.theme.body'), top: 120 },
  },
  'plan-path': {
    view: 'plan',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/plan',
    // The day opens on the plus after its last step: moved to lunch.
    scroll: { to: text(word('lunch')), top: 'middle' },
  },
  plan: {
    view: 'plan',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/plan',
    planner: 'list',
  },
  'step-gallery': {
    view: 'plan',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/plan',
    planner: 'list',
    open: [{ tap: button('plan.addToDay') }, { see: { css: '[role=dialog]' } }],
  },
  'editor-meal': {
    view: 'plan',
    for: 'organizer/choices',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/plan',
    planner: 'list',
    open: [{ tap: text(word('lunch')) }],
    scroll: { to: { text: 'plan.choicesClose.title', dialog: true }, top: 'middle' },
  },
  'editor-transport': {
    view: 'plan',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/plan',
    planner: 'list',
    open: [{ tap: text(word('boat')) }],
    scroll: { to: { text: 'plan.transport.ways.rideshare', dialog: true }, top: 'middle' },
  },
  people: {
    view: 'people',
    for: 'organizer/people',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/people',
  },
  partners: {
    view: 'partners',
    for: 'organizer/partners',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/partners',
  },
  dashboard: {
    view: 'dashboard',
    for: 'organizer/progress',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/dashboard',
    scroll: { to: { css: '#answers' }, top: 110 },
  },
  readiness: {
    view: 'dashboard',
    for: 'organizer/readiness',
    as: 'sara',
    device: 'desktop',
    // Three days before: the choices that close soon count too.
    at: '2027-06-08T10:00:00+02:00',
    path: '/trips/{trip}/dashboard',
    scroll: { to: text('planChecker.title'), top: 110 },
  },
  facilities: {
    view: 'facilities',
    for: 'organizer/progress',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/facilities',
  },
  'trip-settings': {
    view: 'settings',
    for: 'organizer/look',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/settings',
    scroll: { to: text('settings.cover.title'), top: 90 },
  },
  'big-screens': {
    view: 'screens',
    for: 'organizer/look',
    as: 'sara',
    device: 'desktop',
    at: '2027-06-11T10:40:00+02:00',
    path: '/trips/{trip}/screens',
    open: [{ see: text(word('screenLobby')) }],
  },

  // ── Shared moments (docs/plans/shared-moments.md) ─────────────────────────
  'our-map': {
    view: 'our-map',
    for: 'member/map',
    as: 'ahmed',
    at: DAY_TWO,
    path: '/trips/{trip}/our-map',
    open: [{ see: text(word('pinBun')) }],
  },
  prayer: {
    view: 'prayer',
    for: 'member/needs',
    as: 'ahmed',
    at: '2027-06-11T14:20:00+02:00',
    path: '/trips/{trip}/prayer',
  },
  capsule: {
    view: 'capsule',
    for: 'member/photos',
    as: 'ahmed',
    at: '2027-06-11T21:30:00+02:00',
    path: '/trips/{trip}/capsule',
    open: [{ see: { field: 'capsule.to.me' } }],
  },

  // ── Well prepared (docs/plans/well-prepared.md) ───────────────────────────
  'day-line': {
    view: 'journey',
    for: 'member/photos',
    as: 'ahmed',
    at: '2027-06-11T21:30:00+02:00',
    path: '/trips/{trip}',
    open: [{ see: text('book.questions.best') }],
    scroll: { to: text('book.questions.best'), top: 'middle' },
  },
  // In a trip that is over: before its last evening the book is closed.
  'trip-book': {
    view: 'book',
    for: 'member/photos',
    as: 'ahmed',
    at: MONTHS_LATER,
    path: '/trips/{trip}/book',
    open: [{ see: text(word('lineJetty')) }],
    scroll: { to: text('book.questions.best'), top: 90 },
  },
  wifi: {
    view: 'activity',
    for: 'member/around',
    as: 'ahmed',
    at: '2027-06-12T09:20:00+02:00',
    path: '/trips/{trip}/activity/{workshop}',
    scroll: { to: { css: '#wifi' }, top: 200 },
  },
  'see-as': {
    view: 'see-as',
    for: 'organizer/readiness',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/see-as',
    open: [
      { tap: button('allergens.codes.peanuts') },
      { tap: button('profile.accessibilityOptions.wheelchair') },
    ],
    scroll: { to: text('preview.member'), top: 60 },
  },
  'next-time': {
    view: 'activity',
    for: 'organizer/after',
    as: 'sara',
    device: 'desktop',
    at: MONTHS_LATER,
    path: '/trips/{trip}/activity/{dinner}',
    open: [{ see: text(word('stepNote')) }],
    scroll: { to: text('earlier.noteTitle'), top: 'middle' },
  },
  'good-to-know': {
    view: 'good-to-know',
    for: 'member/packing',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/good-to-know',
    open: [{ see: text(word('goodNote')) }],
  },
  'roll-call': {
    view: 'roll-call',
    for: 'group-guide/group',
    as: 'jonas',
    at: '2027-06-11T08:52:00+02:00',
    path: '/trips/{trip}/roll-call',
    open: [{ see: text('rollCall.missing') }],
  },
  footprint: {
    view: 'footprint',
    for: 'organizer/progress',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/footprint',
  },
  tags: {
    view: 'tags',
    for: 'organizer/people',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/tags',
    scroll: { to: text('tags.print'), top: 110 },
  },
  venues: {
    view: 'venues',
    for: 'organizer/partners',
    as: 'sara',
    device: 'desktop',
    at: PLANNING,
    path: '/trips/{trip}/venues',
    open: [{ see: text(word('venueLunch')) }],
  },
  'venue-request': {
    view: 'venue',
    for: 'partner/link',
    at: PLANNING,
    path: '/q/{venueLink}',
  },

  // ── In good company (docs/plans/in-good-company.md) ───────────────────────
  talk: {
    view: 'activity',
    for: 'member/around',
    as: 'ahmed',
    at: '2027-06-11T12:40:00+02:00',
    path: '/trips/{trip}/activity/{lunch}',
    open: [{ see: text('talk.title') }],
    scroll: { to: { css: '#talk' }, top: 180 },
    parts: { another: button('talk.another') },
  },
  'easy-read': {
    view: 'activity',
    for: 'member/my-trip',
    as: 'ahmed',
    at: '2027-06-11T18:20:00+02:00',
    path: '/trips/{trip}/activity/{dinner}',
    // Chosen in Settings, like the simple view.
    phone: { to_easy: '1' },
    open: [{ see: button('easyRead.whole') }],
    scroll: { to: button('easyRead.whole'), top: 'middle' },
    parts: { whole: button('easyRead.whole') },
  },
  'wish-cards': {
    view: 'wishes',
    for: 'member/free-time',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/wishes',
    // He has given some hearts already, so the next hand is his to deal.
    open: [{ tap: { css: '.idea-table button' } }, { see: text('wishes.intro') }],
  },
  soundtrack: {
    view: 'soundtrack',
    for: 'member/free-time',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/soundtrack',
    open: [{ see: text({ plain: 'Dancing Queen' }) }],
  },
  'chat-voice': {
    view: 'chat-group',
    for: 'member/chat',
    as: 'ahmed',
    at: '2027-06-11T08:35:00+02:00',
    path: '/trips/{trip}/chat/group',
    open: [{ see: text(word('voiceText')) }],
    parts: { words: text(word('voiceText')), record: button('chat.voice.record') },
  },
  receipts: {
    view: 'receipts',
    for: 'member/around',
    as: 'ahmed',
    at: DAY_TWO,
    path: '/trips/{trip}/receipts',
    open: [{ see: text(word('receiptBuns')) }],
  },
  'receipts-organizer': {
    view: 'receipts',
    for: 'organizer/after',
    as: 'sara',
    device: 'desktop',
    at: DAY_TWO,
    path: '/trips/{trip}/receipts',
    open: [{ see: text(word('receiptPetrol')) }],
    scroll: { to: text('receipts.waiting'), top: 90 },
  },

  // ── People at home: Ahmed's parents ──────────────────────────────────────
  'at-home': {
    view: 'at-home',
    for: 'member/at-home',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: '/trips/{trip}/at-home',
    open: [{ see: button('atHome.send') }],
    parts: { send: button('atHome.send'), see: text('atHome.see') },
  },
  'home-landed': {
    view: 'journey',
    for: 'member/at-home',
    as: 'ahmed',
    at: '2027-06-10T19:18:00+02:00',
    path: '/trips/{trip}',
    open: [{ see: button('atHome.do.landed') }],
  },
  follow: {
    view: 'follow',
    for: 'member/at-home',
    at: '2027-06-10T19:35:00+02:00',
    path: '/follow/{followLink}',
  },

  // ── The partner: Lena's kitchen ──────────────────────────────────────────
  kitchen: {
    view: 'partner',
    for: 'partner/link',
    at: '2027-06-10T09:00:00+02:00',
    path: '/p/{partnerLink}',
  },
  'kitchen-guests': {
    view: 'partner',
    for: 'partner/guests',
    at: '2027-06-10T09:00:00+02:00',
    path: '/p/{partnerLink}',
    scroll: { to: text('partnerView.needsTitle'), top: 90 },
    parts: { severe: text('allergens.severity.severe'), pen: text('partnerView.pen') },
  },
  'partner-updates': {
    view: 'partner',
    for: 'partner/updates',
    at: '2027-06-11T11:50:00+02:00',
    path: '/p/{partnerLink}',
    scroll: { to: text('partnerView.statusTitle'), top: 200 },
  },
} as const satisfies Record<string, LiveScreen>;

export type LiveScreenId = keyof typeof list;

export const screens: Readonly<Record<LiveScreenId, LiveScreen>> = list;

export const isLiveScreen = (id: string): id is LiveScreenId => Object.hasOwn(screens, id);
