import { describe, expect, it } from 'vitest';
import { bankRate, formatMoney, likelyHome, readAmount, readMoney } from './money';

describe('the converter', () => {
  it('reads amounts the way people type them', () => {
    const cases: [string, number | null][] = [
      ['12', 12],
      ['12,50', 12.5],
      ['12.50', 12.5],
      ['1,200', 1200],
      ['1.200', 1200],
      ['0,125', 0.125],
      ['1.200,50', 1200.5],
      ['1,200.50', 1200.5],
      ['1 200 000', 1_200_000],
      ['1,200,000', 1_200_000],
      ['١٢٫٥', 12.5],
      ['۲۵۰', 250],
      ['', null],
      ['-5', null],
      ['abc', null],
      ['1e9', null],
    ];
    for (const [text, amount] of cases) expect(readAmount(text), text).toBe(amount);
  });

  it('goes from one currency to another through the euro', () => {
    const rates = { date: '2026-12-29', perEuro: { EUR: 1, SEK: 11, TRY: 44 } };
    expect(bankRate(rates, 'SEK', 'TRY')).toBe(4);
    expect(bankRate(rates, 'EUR', 'SYP')).toBeNull();
    expect(bankRate(null, 'EUR', 'SEK')).toBeNull();
  });

  it('guesses the member’s own money, never the destination’s', () => {
    expect(likelyHome('Europe/Stockholm', 'SYP')).toBe('SEK');
    expect(likelyHome('Europe/Stockholm', 'SEK')).toBe('EUR');
    expect(likelyHome('Europe/Berlin', 'EUR')).toBe('USD');
    expect(likelyHome('Etc/UTC', 'TRY')).toBe('EUR');
  });

  it('keeps only settings it understands', () => {
    expect(readMoney('{"home":"SEK","own":{"EUR>SYP":130,"x":1,"EUR>TRY":-2}}')).toEqual({
      home: 'SEK',
      own: { 'EUR>SYP': 130 },
    });
    expect(readMoney('null')).toEqual({ home: null, own: {} });
    expect(readMoney('{')).toEqual({ home: null, own: {} });
  });

  it('leaves out the small change of large amounts', () => {
    expect(formatMoney(12.5, 'EUR', 'en')).toBe('€12.50');
    expect(formatMoney(350, 'EUR', 'en')).toBe('€350');
    expect(formatMoney(123456.78, 'EUR', 'en')).toBe('€123,457');
  });
});
