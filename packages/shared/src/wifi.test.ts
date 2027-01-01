import { describe, expect, it } from 'vitest';
import { wifiPayload, wifiSchema } from './wifi';

describe('a step’s Wi-Fi (docs/plans/close-at-hand.md, section 4)', () => {
  it('writes the code a phone’s camera joins with', () => {
    expect(wifiPayload({ name: 'Fyrvaktaren', password: 'havsbris 2027' })).toBe(
      'WIFI:T:WPA;S:Fyrvaktaren;P:havsbris 2027;;',
    );
    expect(wifiPayload({ name: 'Guest' })).toBe('WIFI:T:nopass;S:Guest;;');
  });

  it('keeps signs that mean something in the code from breaking it', () => {
    expect(wifiPayload({ name: 'Bar; "Kök"', password: 'a:b,c\\d;e' })).toBe(
      'WIFI:T:WPA;S:Bar\\; \\"Kök\\";P:a\\:b\\,c\\\\d\\;e;;',
    );
  });

  it('takes what a network can be called and protected with', () => {
    const ok = (value: unknown) => wifiSchema.safeParse(value).success;
    expect(ok({ name: 'Fyren', password: '12345678', note: 'Room number' })).toBe(true);
    expect(ok({ name: 'Å'.repeat(16) })).toBe(true);
    expect(ok({ name: 'Å'.repeat(17) })).toBe(false);
    expect(ok({ name: ' ' })).toBe(false);
    expect(ok({ name: 'Fyren', password: '1234567' })).toBe(false);
    expect(ok({ name: 'Fyren', password: 'x'.repeat(64) })).toBe(false);
  });
});
