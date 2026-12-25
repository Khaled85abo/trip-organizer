import { describe, expect, it } from 'vitest';
import { parseTicks, ticksKey } from './ticks';

describe('packing ticks', () => {
  it('reads a list of ids, and anything else as none', () => {
    expect([...parseTicks('["swimsuit","powerBank"]')]).toEqual(['swimsuit', 'powerBank']);
    expect(parseTicks('{not json').size).toBe(0);
    expect(parseTicks('{"a":1}').size).toBe(0);
    expect([...parseTicks('["ok",3,null]')]).toEqual(['ok']);
    expect(parseTicks(null).size).toBe(0);
    expect(ticksKey('u1', 't1')).toBe('to_packing:u1:t1');
  });
});
