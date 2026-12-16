import type { Season, WeatherCondition } from '@trip-organizer/shared';
import type { ArtKind } from '@/components/art/kinds';

/**
 * The guide's books and chapters (docs/plans/guide.md, 2–4). The words live in
 * `content/guide/<locale>/<book>/<slug>.mdx`; this file holds what does not
 * change with the language: the order, the illustration, and the weather of
 * the painted scene above each chapter (the story's weather moves with it,
 * plan 3.3).
 */
export const guideBooks = ['story', 'organizer', 'group-guide', 'partner'] as const;
export type GuideBook = (typeof guideBooks)[number];

export interface GuideScene {
  weather: WeatherCondition;
  light: 'day' | 'night';
  season: Season;
  temp: number;
  glow?: boolean;
}

export interface GuideChapter {
  book: GuideBook;
  slug: string;
  art: ArtKind;
  scene: GuideScene;
  /** Reading time, rounded up. */
  minutes: number;
}

const story = (slug: string, art: ArtKind, scene: GuideScene, minutes = 1): GuideChapter => ({
  book: 'story',
  slug,
  art,
  scene,
  minutes,
});
const step = (slug: string, art: ArtKind, scene: GuideScene, minutes = 2): GuideChapter => ({
  book: 'organizer',
  slug,
  art,
  scene,
  minutes,
});

/** Ahmed's weekend on Sandhamn: two weeks before, the week before, the trip, months later. */
export const storyChapters: GuideChapter[] = [
  story('invitation', 'party', { weather: 'cloudy', light: 'day', season: 'spring', temp: 11 }),
  story('six-digits', 'sparkles', { weather: 'cloudy', light: 'day', season: 'spring', temp: 12 }),
  story('tell-them-once', 'care', { weather: 'clear', light: 'night', season: 'spring', temp: 9 }),
  story('things-that-need-you', 'check', {
    weather: 'partly-cloudy',
    light: 'day',
    season: 'spring',
    temp: 14,
  }),
  story('choosing-lunch', 'plate', { weather: 'clear', light: 'day', season: 'spring', temp: 16 }),
  story('getting-there', 'ferry', { weather: 'windy', light: 'day', season: 'spring', temp: 13 }),
  story(
    'trip-morning',
    'sailboat',
    { weather: 'clear', light: 'day', season: 'summer', temp: 18, glow: true },
    2,
  ),
  story('free-afternoon', 'kayak', { weather: 'clear', light: 'day', season: 'summer', temp: 22 }),
  story('plan-changes', 'megaphone', { weather: 'rain', light: 'day', season: 'summer', temp: 14 }),
  story('lost', 'shield', { weather: 'fog', light: 'day', season: 'summer', temp: 13 }, 2),
  story('memories', 'camera', { weather: 'snow', light: 'night', season: 'winter', temp: -3 }),
];

/** Sara's first trip, in nine steps. */
export const organizerSteps: GuideChapter[] = [
  step('start', 'calendar', { weather: 'partly-cloudy', light: 'day', season: 'spring', temp: 12 }),
  step('look', 'sparkles', { weather: 'clear', light: 'day', season: 'spring', temp: 15 }),
  step('plan', 'pin', { weather: 'clear', light: 'day', season: 'spring', temp: 16 }, 3),
  step('choices', 'cloche', { weather: 'cloudy', light: 'day', season: 'spring', temp: 13 }),
  step('invite', 'people', { weather: 'partly-cloudy', light: 'day', season: 'spring', temp: 14 }),
  step('partners', 'store', { weather: 'clear', light: 'day', season: 'spring', temp: 17 }),
  step('progress', 'chart', { weather: 'windy', light: 'day', season: 'spring', temp: 13 }),
  step('on-the-day', 'megaphone', {
    weather: 'clear',
    light: 'day',
    season: 'summer',
    temp: 19,
    glow: true,
  }),
  step('after', 'camera', { weather: 'clear', light: 'night', season: 'summer', temp: 14 }),
];

export const groupGuideChapter: GuideChapter = {
  book: 'group-guide',
  slug: 'group-guide',
  art: 'binoculars',
  scene: { weather: 'clear', light: 'day', season: 'summer', temp: 20 },
  minutes: 2,
};

export const partnerChapter: GuideChapter = {
  book: 'partner',
  slug: 'partner',
  art: 'cloche',
  scene: { weather: 'clear', light: 'day', season: 'summer', temp: 20 },
  minutes: 2,
};

export function chaptersOf(book: GuideBook): GuideChapter[] {
  if (book === 'story') return storyChapters;
  if (book === 'organizer') return organizerSteps;
  return book === 'group-guide' ? [groupGuideChapter] : [partnerChapter];
}

export function findChapter(book: GuideBook, slug: string): GuideChapter | undefined {
  return chaptersOf(book).find((c) => c.slug === slug);
}

/** The address of a chapter in the guide (without the locale). */
export function chapterHref(chapter: GuideChapter): string {
  if (chapter.book === 'story' || chapter.book === 'organizer')
    return `/guide/${chapter.book}/${chapter.slug}`;
  return `/guide/${chapter.book}`;
}
