import type { Season, WeatherCondition } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/kinds';

/**
 * The guide's topics by role (docs/plans/guide.md, 2). The words live in
 * `content/guide/<locale>/<role>/<slug>.mdx`; this file holds what does not
 * change with the language: the order and the sections, the illustration, the
 * weather of the painted band, where the app has it, and what to read next.
 */
export const guideRoles = ['member', 'organizer', 'group-guide', 'partner'] as const;
export type GuideRole = (typeof guideRoles)[number];

/** When the guide's words and screens were last gone through against the app. */
export const guideUpdated = '2027-01-01';

export interface GuideScene {
  weather: WeatherCondition;
  light: 'day' | 'night';
  season: Season;
  temp: number;
  glow?: boolean;
}

export type GuideSectionId =
  'start' | 'before' | 'during' | 'health' | 'after' | 'more' | 'setUp' | 'people' | 'departure';

export interface GuideTopic {
  role: GuideRole;
  slug: string;
  art: ArtKind;
  scene: GuideScene;
  /** The way there in the app, as keys of its own messages: Settings › Packing list. */
  where?: readonly string[];
  /** Topics that help with the same task, as `role/slug`. */
  related?: readonly string[];
}

export interface GuideSection {
  /** Named by `guide.sections.<id>`; a role with a few topics has one unnamed section. */
  id: GuideSectionId | null;
  topics: readonly GuideTopic[];
}

type Details = Omit<GuideTopic, 'role' | 'slug'>;

const spring: GuideScene = { weather: 'partly-cloudy', light: 'day', season: 'spring', temp: 14 };
const springSun: GuideScene = { weather: 'clear', light: 'day', season: 'spring', temp: 16 };
const summer: GuideScene = { weather: 'clear', light: 'day', season: 'summer', temp: 20 };
const summerMorning: GuideScene = { ...summer, temp: 18, glow: true };
const summerClouds: GuideScene = { ...summer, weather: 'partly-cloudy', temp: 19 };
const wind: GuideScene = { ...summer, weather: 'windy', temp: 16 };
const rain: GuideScene = { ...summer, weather: 'rain', temp: 14 };
const fog: GuideScene = { ...summer, weather: 'fog', temp: 13 };
const summerNight: GuideScene = { ...summer, light: 'night', temp: 14 };
const winterNight: GuideScene = { weather: 'snow', light: 'night', season: 'winter', temp: -3 };

function sections(
  role: GuideRole,
  list: readonly (readonly [GuideSectionId | null, Readonly<Record<string, Details>>])[],
): readonly GuideSection[] {
  return list.map(([id, topics]) => ({
    id,
    topics: Object.entries(topics).map(([slug, details]) => ({ role, slug, ...details })),
  }));
}

const guide: Record<GuideRole, readonly GuideSection[]> = {
  member: sections('member', [
    [
      'start',
      {
        join: { art: 'party', scene: spring, related: ['member/around', 'member/needs'] },
        around: { art: 'pin', scene: springSun, related: ['member/todos', 'member/my-trip'] },
        needs: {
          art: 'care',
          scene: springSun,
          where: ['nav.settings', 'nav.dietary'],
          related: ['member/meals', 'member/allergy-card'],
        },
      },
    ],
    [
      'before',
      {
        todos: {
          art: 'check',
          scene: spring,
          where: ['tripNav.todo'],
          related: ['member/meals', 'member/notifications'],
        },
        meals: {
          art: 'plate',
          scene: springSun,
          where: ['nav.myTrip'],
          related: ['member/needs', 'member/allergy-card'],
        },
        travel: {
          art: 'ferry',
          scene: { ...spring, weather: 'windy' },
          where: ['nav.myTrip'],
          related: ['member/map', 'member/at-home'],
        },
        'at-home': {
          art: 'plane',
          scene: springSun,
          where: ['nav.settings', 'atHome.title'],
          related: ['member/travel', 'member/passport'],
        },
        packing: {
          art: 'folder',
          scene: { ...spring, weather: 'cloudy' },
          where: ['nav.settings', 'packing.title'],
          related: ['member/travel', 'member/around'],
        },
      },
    ],
    [
      'during',
      {
        'my-trip': {
          art: 'sailboat',
          scene: summerMorning,
          where: ['nav.myTrip'],
          related: ['member/map', 'member/offline'],
        },
        map: {
          art: 'binoculars',
          scene: summer,
          where: ['tripNav.map'],
          related: ['member/help', 'member/offline'],
        },
        notifications: {
          art: 'megaphone',
          scene: rain,
          where: ['nav.settings', 'notificationSettings.title'],
          related: ['member/todos', 'member/chat'],
        },
        chat: {
          art: 'chat',
          scene: summerClouds,
          where: ['chat.title'],
          related: ['member/notifications', 'member/help'],
        },
        'free-time': {
          art: 'kayak',
          scene: summer,
          where: ['nav.myTrip'],
          related: ['member/chat', 'member/my-trip'],
        },
        offline: {
          art: 'hiking',
          scene: fog,
          where: ['nav.settings', 'storage.title'],
          related: ['member/map', 'member/my-trip'],
        },
      },
    ],
    [
      'health',
      {
        'allergy-card': {
          art: 'salad',
          scene: summer,
          where: ['nav.settings', 'allergyCard.title'],
          related: ['member/needs', 'member/meals'],
        },
        help: {
          art: 'shield',
          scene: fog,
          where: ['tripNav.map', 'help.ask'],
          related: ['member/map', 'member/safety'],
        },
        safety: { art: 'people', scene: rain, related: ['member/help', 'member/notifications'] },
      },
    ],
    [
      'after',
      {
        photos: {
          art: 'camera',
          scene: winterNight,
          where: ['nav.settings', 'tripNav.photos'],
          related: ['member/passport', 'member/account'],
        },
        passport: {
          art: 'ticket',
          scene: summerNight,
          where: ['nav.settings', 'passport.title'],
          related: ['member/photos', 'member/my-trip'],
        },
      },
    ],
    [
      'more',
      {
        account: {
          art: 'gear',
          scene: springSun,
          where: ['nav.settings'],
          related: ['member/notifications', 'member/needs'],
        },
        faq: { art: 'sparkles', scene: summerClouds, related: ['member/join', 'member/offline'] },
      },
    ],
  ]),
  organizer: sections('organizer', [
    [
      'setUp',
      {
        start: {
          art: 'calendar',
          scene: spring,
          where: ['nav.home', 'trips.new'],
          related: ['organizer/plan', 'organizer/people'],
        },
        look: {
          art: 'sparkles',
          scene: springSun,
          where: ['nav.settings', 'nav.tripSettings'],
          related: ['organizer/start', 'organizer/data'],
        },
        plan: {
          art: 'pin',
          scene: springSun,
          where: ['tripNav.plan'],
          related: ['organizer/choices', 'organizer/readiness'],
        },
        choices: {
          art: 'cloche',
          scene: { ...spring, weather: 'cloudy' },
          where: ['tripNav.plan'],
          related: ['organizer/progress', 'organizer/partners'],
        },
      },
    ],
    [
      'people',
      {
        people: {
          art: 'people',
          scene: spring,
          where: ['nav.settings', 'tripNav.people'],
          related: ['organizer/data', 'group-guide/role'],
        },
        partners: {
          art: 'store',
          scene: springSun,
          where: ['nav.settings', 'tripNav.partners'],
          related: ['partner/link', 'organizer/data'],
        },
      },
    ],
    [
      'departure',
      {
        progress: {
          art: 'chart',
          scene: { ...spring, weather: 'windy' },
          where: ['nav.settings', 'tripNav.dashboard'],
          related: ['organizer/choices', 'organizer/readiness'],
        },
        readiness: {
          art: 'check',
          scene: spring,
          where: ['nav.settings', 'tripNav.dashboard', 'planChecker.title'],
          related: ['organizer/plan', 'organizer/progress'],
        },
      },
    ],
    [
      'during',
      {
        changes: {
          art: 'megaphone',
          scene: rain,
          where: ['tripNav.plan'],
          related: ['organizer/chat', 'member/notifications'],
        },
        chat: {
          art: 'chat',
          scene: summerClouds,
          where: ['chat.title'],
          related: ['organizer/changes', 'member/chat'],
        },
        help: {
          art: 'shield',
          scene: fog,
          where: ['tripNav.map'],
          related: ['organizer/safety', 'group-guide/help'],
        },
        safety: {
          art: 'binoculars',
          scene: wind,
          where: ['nav.settings', 'safety.title'],
          related: ['organizer/help', 'member/safety'],
        },
      },
    ],
    [
      'after',
      {
        after: {
          art: 'camera',
          scene: summerNight,
          related: ['member/photos', 'organizer/data'],
        },
        data: { art: 'folder', scene: winterNight, related: ['organizer/people', 'member/needs'] },
      },
    ],
    [
      'more',
      {
        faq: {
          art: 'gear',
          scene: summerClouds,
          related: ['organizer/people', 'organizer/changes'],
        },
      },
    ],
  ]),
  'group-guide': sections('group-guide', [
    [
      null,
      {
        role: {
          art: 'binoculars',
          scene: summerMorning,
          related: ['member/my-trip', 'member/offline'],
        },
        help: {
          art: 'shield',
          scene: fog,
          where: ['tripNav.map'],
          related: ['member/help', 'member/map'],
        },
        group: {
          art: 'people',
          scene: summer,
          where: ['nav.settings', 'find.title'],
          related: ['member/map', 'organizer/safety'],
        },
      },
    ],
  ]),
  partner: sections('partner', [
    [
      null,
      {
        link: { art: 'store', scene: summer },
        guests: { art: 'cloche', scene: summerClouds },
        updates: { art: 'megaphone', scene: summerMorning },
      },
    ],
  ]),
};

/** What most readers come for, on the guide's start page. */
export const commonTasks = [
  'member/join',
  'member/needs',
  'member/notifications',
  'member/offline',
  'member/help',
  'organizer/start',
  'organizer/people',
  'organizer/changes',
] as const;

export function isGuideRole(value: string): value is GuideRole {
  return (guideRoles as readonly string[]).includes(value);
}

export function sectionsOf(role: GuideRole): readonly GuideSection[] {
  return guide[role];
}

export function topicsOf(role: GuideRole): GuideTopic[] {
  return guide[role].flatMap((section) => section.topics);
}

export function allTopics(): GuideTopic[] {
  return guideRoles.flatMap(topicsOf);
}

export function findTopic(role: string, slug: string): GuideTopic | undefined {
  return isGuideRole(role) ? topicsOf(role).find((t) => t.slug === slug) : undefined;
}

/** A topic by its `role/slug`, as `related` and `commonTasks` name it. */
export function topicByKey(key: string): GuideTopic {
  const [role = '', slug = ''] = key.split('/');
  const topic = findTopic(role, slug);
  if (!topic) throw new Error(`No guide topic ${key}`);
  return topic;
}

export const topicKey = (topic: GuideTopic): string => `${topic.role}/${topic.slug}`;

/** The address of a topic in the guide (without the locale). */
export const topicHref = (topic: GuideTopic): string => `/guide/${topicKey(topic)}`;

/** Each role's illustration. */
export const roleArt: Record<GuideRole, ArtKind> = {
  member: 'sailboat',
  organizer: 'calendar',
  'group-guide': 'binoculars',
  partner: 'cloche',
};

/**
 * Where the addresses of the first guide (a story in chapters, until December
 * 2026) went: links in old emails and saved pages keep working
 * (next.config.ts, `redirects`).
 */
export const movedPages: Readonly<Record<string, string>> = {
  story: 'member',
  'story/invitation': 'member/join',
  'story/six-digits': 'member/join',
  'story/tell-them-once': 'member/needs',
  'story/things-that-need-you': 'member/todos',
  'story/choosing-lunch': 'member/meals',
  'story/getting-there': 'member/travel',
  'story/trip-morning': 'member/my-trip',
  'story/free-afternoon': 'member/free-time',
  'story/plan-changes': 'member/notifications',
  'story/lost': 'member/help',
  'story/memories': 'member/photos',
  'organizer/invite': 'organizer/people',
  'organizer/on-the-day': 'organizer/changes',
};
