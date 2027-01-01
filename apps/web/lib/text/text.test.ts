import { describe, expect, it } from 'vitest';
import { commaList, isolate, ltr, route, spokenText } from './bidi';
import { fold } from './fold';

describe('commaList', () => {
  it('uses the language’s own comma, and always one', () => {
    expect(commaList(['Волны', 'Чайки'], 'ru')).toBe('Волны, Чайки');
    expect(commaList(['أمواج', 'نوارس'], 'ar')).toBe('أمواج، نوارس');
    expect(commaList([], 'en')).toBe('');
  });
});

describe('fold', () => {
  it('ignores case, accents and Nordic letters', () => {
    expect(fold('Strömkajen')).toBe('stromkajen');
    expect(fold('Tromsø')).toBe('tromso');
    expect(fold('Café')).toBe('cafe');
    expect(fold('Ayvalık')).toBe('ayvalik');
    expect(fold('İzmir')).toBe('izmir');
    expect(fold('Straße')).toBe('strasse');
    expect(fold('Ёлка')).toBe(fold('елка'));
  });

  it('ignores Arabic marks and spelling variants people type either way', () => {
    expect(fold('أوبر')).toBe(fold('اوبر'));
    expect(fold('إفطار')).toBe(fold('افطار'));
    expect(fold('آيس كريم')).toBe(fold('ايس كريم'));
    expect(fold('قهوةٌ')).toBe(fold('قهوه'));
    expect(fold('مستشفى')).toBe(fold('مستشفي'));
    expect(fold('مـتـحـف')).toBe(fold('متحف'));
  });
});

describe('bidi', () => {
  it('keeps a phone number left to right inside any sentence', () => {
    expect(ltr('+46 70 123 45 67')).toBe('⁦+46 70 123 45 67⁩');
  });

  it('isolates a name so it keeps its own direction', () => {
    expect(isolate('Strömkajen')).toBe('⁨Strömkajen⁩');
  });

  it('points a route the way the line reads', () => {
    expect(route(['Sandhamn', 'Strömkajen'], 'en')).toBe('⁨Sandhamn⁩ → ⁨Strömkajen⁩');
    expect(route(['Sandhamn', 'Strömkajen'], 'ar')).toBe('⁨Sandhamn⁩ ← ⁨Strömkajen⁩');
    expect(route(['Sandhamn', undefined], 'ar')).toBe('⁨Sandhamn⁩');
  });

  it('gives a voice the words without the marks', () => {
    expect(spokenText(route(['Sandhamn', 'Strömkajen'], 'ar'))).toBe('Sandhamn, Strömkajen');
  });
});
