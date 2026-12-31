import { describe, expect, it } from 'vitest';
import {
  flavourOf,
  flavours,
  goesWellAfter,
  ideaKinds,
  inSeason,
  isWishKind,
  rollIdeas,
  topWishes,
  tripFlavours,
  wishDeck,
  wishKinds,
} from './ideas';
import { stepArts, stepKind, stepKinds, type StepKind } from './steps';

const kind = (id: string) => stepKind(id)!;
/** A die that always falls the same way. */
const always = (n: number) => () => n;
/** A die with many faces, the same every run. */
const dice = (seed = 1) => {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const STOCKHOLM = 59.3;
const DUBAI = 25.2;
const CAPE_TOWN = -33.9;
const SINGAPORE = 1.3;

describe('seasons', () => {
  it('follow the north, turn round in the south, and need snow where there is some', () => {
    expect(inSeason(kind('skiing'), 1, STOCKHOLM)).toBe(true);
    expect(inSeason(kind('skiing'), 7, STOCKHOLM)).toBe(false);
    expect(inSeason(kind('skiing'), 1, DUBAI)).toBe(false);
    expect(inSeason(kind('beach'), 1, CAPE_TOWN)).toBe(true);
    expect(inSeason(kind('beach'), 7, CAPE_TOWN)).toBe(false);
    expect(inSeason(kind('beach'), 1, SINGAPORE)).toBe(true);
    expect(inSeason(kind('northernLights'), 12, CAPE_TOWN)).toBe(false);
    expect(inSeason(kind('museum'), 1)).toBe(true);
    // Unknown place: the north.
    expect(inSeason(kind('beach'), 1)).toBe(false);
  });

  it('leave enough to deal in every month', () => {
    for (let month = 1; month <= 12; month++)
      expect(ideaKinds.filter((k) => inSeason(k, month, STOCKHOLM)).length).toBeGreaterThan(40);
  });
});

describe('flavours', () => {
  it('come from what a step is, not from how it gets there', () => {
    expect(flavourOf({ type: 'meal', config: {} })).toBe('food');
    expect(flavourOf({ type: 'ticketed', art: 'zoo' })).toBe('experiences');
    expect(flavourOf({ type: 'ticketed', art: 'bike' })).toBe('active');
    expect(flavourOf({ type: 'transport', art: 'bike', config: { mode: 'bike' } })).toBeNull();
    expect(flavourOf({ type: 'briefing', art: 'shield' })).toBeNull();
    expect(flavourOf({ type: 'custom', art: 'hotel' })).toBeNull();
    expect(flavourOf({ type: 'custom' })).toBeNull();
  });

  it('count the steps that are still on', () => {
    const mix = tripFlavours([
      { type: 'meal', config: {} },
      { type: 'meal', config: {}, status: 'cancelled' },
      { type: 'custom', art: 'sauna' },
    ]);
    expect(mix).toMatchObject({ food: 1, wellbeing: 1, sights: 0 });
    expect(Object.keys(mix)).toEqual([...flavours]);
  });

  it('can each be reached with a card', () => {
    for (const f of flavours) expect(ideaKinds.some((k) => k.category === f)).toBe(true);
  });
});

describe('rolling for ideas', () => {
  it('starts with a wish, then what goes well after the last step, then a new flavour', () => {
    const hand = rollIdeas({
      steps: [{ type: 'free_time', art: 'hiking' }],
      last: { type: 'free_time', art: 'hiking' },
      month: 1,
      latitude: STOCKHOLM,
      hearts: { zoo: 4 },
      random: always(0),
    });
    expect(hand.map((h) => h.reason)).toEqual(['wish', 'after', 'flavour']);
    expect(hand[0]).toMatchObject({ kind: { id: 'zoo' }, hearts: 4 });
    expect(goesWellAfter('hiking')).toContain(hand[1]!.kind.id);
  });

  it('deals three kinds from three categories, in season, and none that is there or on the table', () => {
    const random = dice();
    let not: string[] = [];
    for (let n = 0; n < 200; n++) {
      const hand = rollIdeas({
        steps: [{ type: 'ticketed', art: 'zoo' }],
        month: 1,
        latitude: STOCKHOLM,
        not,
        random,
      });
      expect(new Set(hand.map((h) => h.kind.id)).size).toBe(3);
      expect(new Set(hand.map((h) => h.kind.category)).size).toBe(3);
      for (const { kind: k } of hand) {
        expect(inSeason(k, 1, STOCKHOLM)).toBe(true);
        expect(k.art).not.toBe('zoo');
        expect(not).not.toContain(k.id);
      }
      not = hand.map((h) => h.kind.id);
    }
  });

  it('still deals when the trip has everything', () => {
    const steps = stepKinds.map((k) => ({ type: k.type, art: k.art }));
    expect(rollIdeas({ steps, month: 6, random: dice() })).toHaveLength(3);
  });

  it('never deals a journey, a briefing or a drink', () => {
    const ids = ideaKinds.map((k) => k.id);
    for (const id of ['bus', 'safety', 'hotel', 'wineTasting', 'afterWork', 'iftar', 'custom'])
      expect(ids).not.toContain(id);
  });

  it('knows only looks and kinds that exist in what goes well together', () => {
    for (const art of stepArts)
      for (const id of goesWellAfter(art)) {
        expect(stepKind(id), id).toBeDefined();
        expect(
          ideaKinds.map((k) => k.id),
          id,
        ).toContain(id);
      }
  });
});

describe('wish cards', () => {
  const deck = (seed: string, answered: string[] = []) =>
    wishDeck({ seed, answered: new Set(answered), month: 6, latitude: STOCKHOLM });
  const ids = (cards: StepKind[]) => cards.map((k) => k.id);

  it('are the same for a member who comes back, and others for somebody else', () => {
    expect(ids(deck('anna'))).toEqual(ids(deck('anna')));
    expect(ids(deck('anna'))).not.toEqual(ids(deck('ben')));
  });

  it('go on where the member stopped, and are never asked twice', () => {
    const all = ids(deck('anna'));
    expect(ids(deck('anna', all.slice(0, 8)))).toEqual(all.slice(8));
    expect(new Set(all).size).toBe(all.length);
  });

  it('take the categories by turns', () => {
    expect(
      new Set(
        deck('anna')
          .slice(0, 7)
          .map((k) => k.category),
      ).size,
    ).toBe(7);
  });

  it('ask nothing that would say what somebody believes or drinks', () => {
    for (const id of ['placeOfWorship', 'iftar', 'wineTasting', 'afterWork'])
      expect(isWishKind(id)).toBe(false);
    expect(isWishKind('zoo')).toBe(true);
    expect(isWishKind('dragon')).toBe(false);
  });

  it('are listed with the most loved first', () => {
    expect(
      topWishes({ zoo: 1, sauna: 3, museum: 0, placeOfWorship: 9 }).map((w) => [
        w.kind.id,
        w.hearts,
      ]),
    ).toEqual([
      ['sauna', 3],
      ['zoo', 1],
    ]);
    expect(wishKinds.length).toBeGreaterThan(60);
  });
});
