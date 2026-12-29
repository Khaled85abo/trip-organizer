import type { SyncMoment } from '@trip-organizer/shared';
import { describe, expect, it } from 'vitest';
import { clockOffset, clockSample } from './clock';
import {
  animationDelay,
  countAt,
  GLOW_SECONDS,
  syncPhase,
  untilNextSecond,
  WAVE_SECONDS,
  waveIsUp,
} from './moment';

const START = Date.parse('2026-06-05T18:00:00.000Z');
const moment: SyncMoment = {
  id: 'm',
  kind: 'light',
  text: null,
  startAt: '2026-06-05T18:00:00.000Z',
  endsAt: '2026-06-05T18:00:30.000Z',
};

describe('the phone’s clock against the server’s', () => {
  it('takes the quickest of the answers', () => {
    const server = (ms: number) => new Date(START + ms).toISOString();
    // This phone is three minutes behind; the first answer took long on its way back.
    const phone = START - 180_000;
    const slow = clockSample(phone, server(50), phone + 900);
    const quick = clockSample(phone + 1_000, server(1_040), phone + 1_080);
    expect(slow.offset).not.toBe(180_000);
    expect(clockOffset([slow, quick])).toBe(180_000);
  });
});

describe('a moment', () => {
  it('gets ready, runs and is over at the same time on every phone', () => {
    expect(syncPhase(moment, START - 4_200)).toEqual({ phase: 'ready', secondsLeft: 5 });
    expect(syncPhase(moment, START)).toEqual({ phase: 'on', second: 0 });
    expect(syncPhase(moment, START + 12_999)).toEqual({ phase: 'on', second: 12 });
    expect(syncPhase(moment, START + 30_000)).toEqual({ phase: 'over' });
  });

  it('changes on whole seconds from the start', () => {
    expect(untilNextSecond(moment, START - 4_200)).toBe(200);
    expect(untilNextSecond(moment, START)).toBe(1_000);
    expect(untilNextSecond(moment, START + 1_250)).toBe(750);
  });

  it('counts ten to one and then cheers', () => {
    expect([0, 1, 9, 10, 17].map(countAt)).toEqual([10, 9, 1, 0, 0]);
  });

  it('moves a phone that joins late to where the others are', () => {
    expect([0, 1, 2, 3, 4].map(waveIsUp)).toEqual([true, true, false, false, true]);
    expect(animationDelay(moment, START + 9_300, WAVE_SECONDS)).toBe('-1300ms');
  });

  it('never flashes more than once a second', () => {
    expect(GLOW_SECONDS).toBeGreaterThanOrEqual(1);
  });
});
