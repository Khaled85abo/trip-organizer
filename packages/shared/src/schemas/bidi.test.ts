import { describe, expect, it } from 'vitest';
import { normalizeChatText } from './chat';
import { translatableTextSchema } from './common';
import { displayNameSchema } from './signIn';

/**
 * Text-direction controls are dropped wherever people type: they could make a
 * link read as one address and open another (docs/plans/security-review-2.md, S47).
 */
const RLO = '‮';
const isolate = '⁦';

describe('direction controls', () => {
  it('are dropped from chat messages', () => {
    const spoof = `${RLO}https://evil.example/?/nigol/moc.knab.www//:sptth`;
    expect(normalizeChatText(spoof)).toBe('https://evil.example/?/nigol/moc.knab.www//:sptth');
  });

  it('are dropped from names and translatable text', () => {
    expect(displayNameSchema.parse(`Anna${RLO}gpj.exe`)).toBe('Annagpj.exe');
    expect(
      translatableTextSchema.parse({ default: `Lunch${isolate}`, i18n: { sv: `${RLO}Lunch` } }),
    ).toEqual({ default: 'Lunch', i18n: { sv: 'Lunch' } });
  });

  it('leave the marks and joiners right-to-left writing needs', () => {
    // Persian with a zero-width non-joiner, and a right-to-left mark.
    const persian = 'می‌خواهم‏';
    expect(displayNameSchema.parse(persian)).toBe(persian);
    expect(normalizeChatText(persian)).toBe(persian);
  });
});
