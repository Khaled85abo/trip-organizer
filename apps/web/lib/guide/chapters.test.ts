import { describe, expect, it } from 'vitest';
import { plateFor, weatherConditions } from '@trip-organizer/shared';
import {
  chapterHref,
  chaptersOf,
  findChapter,
  guideBooks,
  organizerSteps,
  storyChapters,
} from './chapters';
import { shotAnchor, shotInfo, shotLocale, shotSrc } from './shots';

describe('the guide’s chapters', () => {
  it('has the story in eleven chapters and the handbook in nine steps', () => {
    expect(storyChapters).toHaveLength(11);
    expect(organizerSteps).toHaveLength(9);
    for (const book of guideBooks) expect(chaptersOf(book).length).toBeGreaterThan(0);
  });

  it('gives each chapter its own address', () => {
    const hrefs = guideBooks.flatMap((book) => chaptersOf(book).map(chapterHref));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(chapterHref(storyChapters[2]!)).toBe('/guide/story/tell-them-once');
    expect(chapterHref(chaptersOf('partner')[0]!)).toBe('/guide/partner');
    expect(findChapter('story', 'lost')?.art).toBe('shield');
    expect(findChapter('story', 'nope')).toBeUndefined();
  });

  it('paints every chapter with a weather the scenes know', () => {
    for (const book of guideBooks)
      for (const { scene } of chaptersOf(book)) {
        expect(weatherConditions).toContain(scene.weather);
        expect(
          plateFor({ condition: scene.weather, light: scene.light, season: scene.season }),
        ).toBeTruthy();
      }
  });

  it('lets the story’s weather move with it: from a cloudy spring day to a snowy winter night', () => {
    expect(storyChapters[0]!.scene).toMatchObject({ weather: 'cloudy', season: 'spring' });
    expect(findChapter('story', 'lost')!.scene.weather).toBe('fog');
    expect(storyChapters.at(-1)!.scene).toMatchObject({
      weather: 'snow',
      light: 'night',
      season: 'winter',
    });
  });
});

describe('the guide’s captures', () => {
  it('serves each language its own capture, and English to the others', () => {
    expect(shotSrc('consent', 'sv', 'dark')).toBe('/guide/shots/sv/dark/consent.webp');
    expect(shotLocale('en-XB')).toBe('en');
    expect(shotSrc('consent', 'en-XB', 'light')).toBe('/guide/shots/en/light/consent.webp');
  });

  it('knows where the parts of a captured screen are, falling back to the English capture', () => {
    const info = shotInfo('profile-allergy');
    expect(info?.device).toBe('phone');
    const box = shotAnchor(info!, 'sv', 'severe');
    expect(box).toBeDefined();
    for (const value of Object.values(box!)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
    expect(shotAnchor(info!, 'en-XB', 'severe')).toEqual(shotAnchor(info!, 'en', 'severe'));
    expect(shotAnchor(info!, 'en', 'nope')).toBeUndefined();
  });
});
