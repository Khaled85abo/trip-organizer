import { describe, expect, it } from 'vitest';
import { plateFor, weatherConditions } from '@trip-organizer/shared';
import en from '@/messages/en.json';
import { shotAnchor, shotInfo, shotLocale, shotSrc } from './shots';
import {
  allTopics,
  commonTasks,
  findTopic,
  guideRoles,
  movedPages,
  sectionsOf,
  topicByKey,
  topicHref,
  topicsOf,
} from './topics';

const message = (key: string) =>
  key.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown>)?.[part], en);

describe('the guide’s topics', () => {
  it('has something for every role, each at its own address', () => {
    for (const role of guideRoles) expect(topicsOf(role).length).toBeGreaterThan(2);
    const hrefs = allTopics().map(topicHref);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(topicHref(findTopic('member', 'needs')!)).toBe('/guide/member/needs');
    expect(findTopic('member', 'nope')).toBeUndefined();
    expect(findTopic('nobody', 'needs')).toBeUndefined();
  });

  it('names every section and role in the messages', () => {
    for (const role of guideRoles) {
      expect(message(`guide.roles.${role}.title`)).toBeTypeOf('string');
      for (const { id } of sectionsOf(role))
        if (id) expect(message(`guide.sections.${id}`)).toBeTypeOf('string');
    }
  });

  it('shows the way in the app by names the app has', () => {
    for (const { where = [] } of allTopics())
      for (const key of where) expect(message(key), key).toBeTypeOf('string');
  });

  it('leads on only to topics that exist, and never to the same page', () => {
    for (const topic of allTopics())
      for (const key of topic.related ?? [])
        expect(topicHref(topicByKey(key))).not.toBe(topicHref(topic));
    for (const key of commonTasks) expect(topicByKey(key)).toBeDefined();
  });

  it('keeps the addresses of the first guide working', () => {
    for (const to of Object.values(movedPages))
      if (to !== 'member') expect(topicByKey(to)).toBeDefined();
    // An address that still exists must not be sent elsewhere.
    for (const from of Object.keys(movedPages))
      expect(findTopic(...(from.split('/') as [string, string]))).toBeUndefined();
  });

  it('paints every topic with a weather the scenes know', () => {
    for (const { scene } of allTopics()) {
      expect(weatherConditions).toContain(scene.weather);
      expect(
        plateFor({ condition: scene.weather, light: scene.light, season: scene.season }),
      ).toBeTruthy();
    }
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
