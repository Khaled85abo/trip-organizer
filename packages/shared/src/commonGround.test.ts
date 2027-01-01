import { describe, expect, it } from 'vitest';
import { inCommon, talkTopics, type CardFacts } from './commonGround';

const card = (id: string, facts: Partial<CardFacts> = {}): CardFacts => ({
  id,
  interests: [],
  funFacts: {},
  ...facts,
});
const me = card('me', {
  interests: ['climbing', 'baking'],
  funFacts: { dreamDestination: 'Island', hometown: 'Umeå', hiddenTalent: 'Juggling' },
});

describe('common ground (docs/plans/in-good-company.md, section 2)', () => {
  it('is what both chose, in the list’s own order', () => {
    const lukas = card('lukas', { interests: ['baking', 'reading', 'climbing'] });
    expect(inCommon(me, lukas)).toEqual({ interests: ['climbing', 'baking'], answers: [] });
  });

  it('finds answers alike whatever the spelling, and keeps the other’s own words', () => {
    const mei = card('mei', { funFacts: { dreamDestination: ' ISLAND! ', hometown: 'Lund' } });
    expect(inCommon(me, mei).answers).toEqual([
      { prompt: 'dreamDestination', answer: ' ISLAND! ' },
    ]);
  });

  it('says nothing of talents both have, nor of answers without a letter', () => {
    const odd = card('odd', { funFacts: { hiddenTalent: 'juggling', hometown: '?' } });
    expect(inCommon(card('x', { funFacts: { hometown: '!' } }), odd).answers).toEqual([]);
    expect(inCommon(me, odd)).toEqual({ interests: [], answers: [] });
  });

  it('offers what is shared first, one of each person, and never the reader', () => {
    const others = [
      me,
      card('a', { interests: ['baking'], funFacts: { dreamDestination: 'island' } }),
      card('b', { funFacts: { askMeAbout: 'bees' } }),
      card('c', { interests: ['climbing'], funFacts: { askMeAbout: 'maps' } }),
      card('d'),
    ];
    const topics = talkTopics(me, others, 'today');
    expect(topics.map((t) => t.kind)).toEqual(['interests', 'interests', 'ask', 'ask', 'answer']);
    expect(new Set(topics.slice(0, 2).map((t) => t.memberId))).toEqual(new Set(['a', 'c']));
    expect(topics.some((t) => t.memberId === 'me' || t.memberId === 'd')).toBe(false);
    // The same all evening.
    expect(talkTopics(me, others, 'today')).toEqual(topics);
  });
});
