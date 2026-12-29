import { describe, expect, it } from 'vitest';
import { nextSpeed, shapeOf, VOICE_PEAKS } from './voice';
import { sendChatMessageInputSchema } from './schemas/chat';

describe('the shape of a voice message', () => {
  it('has the same number of bars however long it is', () => {
    expect(shapeOf([0.5])).toHaveLength(VOICE_PEAKS);
    expect(shapeOf(Array.from({ length: 1201 }, () => 0.2))).toHaveLength(VOICE_PEAKS);
    expect(shapeOf([], 4)).toEqual([0, 0, 0, 0]);
  });

  it('is measured against its loudest moment', () => {
    expect(shapeOf([0, 0.25, 1, 0.25], 4)).toEqual([0, 50, 100, 50]);
    expect(shapeOf([0, 0.01, 0.04, 0.01], 4)).toEqual([0, 50, 100, 50]);
  });

  it('stays flat for silence', () => {
    expect(shapeOf([0.001, 0.002, 0.001, 0], 4)).toEqual([0, 0, 0, 0]);
  });
});

describe('how fast it is played', () => {
  it('goes round', () => {
    expect([1, 1.5, 2].map(nextSpeed)).toEqual([1.5, 2, 1]);
    expect(nextSpeed(3)).toBe(1);
  });
});

describe('a message', () => {
  const base = { tripId: 'abcdefghij', to: { kind: 'trip' }, clientId: 'c1' };
  it('is text, a voice, or a voice with its words', () => {
    const ok = (extra: object) =>
      sendChatMessageInputSchema.safeParse({ ...base, ...extra }).success;
    expect(ok({ text: 'Hello' })).toBe(true);
    expect(ok({ voiceId: 'upload1234' })).toBe(true);
    expect(ok({ voiceId: 'upload1234', text: 'We are late' })).toBe(true);
    expect(ok({})).toBe(false);
    expect(ok({ text: '  ' })).toBe(false);
  });
});
