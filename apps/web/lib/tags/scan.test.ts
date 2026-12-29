import { createHash } from 'node:crypto';
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { TAG_HASH_LENGTH } from '@trip-organizer/shared';
import { memberOfCode } from './scan';

const token = 'AbCdEfGhIjKlMnOpQrStUv';
const hash = createHash('sha256').update(token).digest('hex').slice(0, TAG_HASH_LENGTH);
const codes = { [hash]: 'm1' };

describe('whose code it is', () => {
  it('knows a tag of this trip from the kept hashes, without asking the server', async () => {
    expect(await memberOfCode(`https://trips.example/t/${token}`, codes)).toBe('m1');
    expect(await memberOfCode(`https://trips.example/sv/t/${token}`, codes)).toBe('m1');
  });

  it('knows nobody for another trip’s tag, a ticket or a web address', async () => {
    expect(await memberOfCode(`https://trips.example/t/${'z'.repeat(22)}`, codes)).toBeNull();
    expect(await memberOfCode('M1DOE/JANE EABC123 ARNHELAY', codes)).toBeNull();
    expect(await memberOfCode('https://example.com', codes)).toBeNull();
  });
});

describe('our own reader', () => {
  it('is a function that answers nothing for an empty picture', () => {
    const side = 60;
    expect(jsQR(new Uint8ClampedArray(side * side * 4).fill(255), side, side)).toBeNull();
  });
});
