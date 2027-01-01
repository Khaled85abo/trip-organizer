import { describe, expect, it } from 'vitest';
import { LONG_SENTENCE, readingHints, sentencesOf } from './easyRead';

describe('sentences', () => {
  it('splits by the language’s rules, and always at a new line', () => {
    expect(sentencesOf('Meet at 9. Bring boots!\nLunch is outside', 'en')).toEqual([
      'Meet at 9.',
      'Bring boots!',
      'Lunch is outside',
    ]);
    expect(sentencesOf('هل أنت مستعد؟ نلتقي في الميناء.', 'ar')).toHaveLength(2);
    expect(sentencesOf('Vi ses kl. 9 vid kajen. Ta med stövlar.', 'sv')).toEqual([
      'Vi ses kl. 9 vid kajen.',
      'Ta med stövlar.',
    ]);
    expect(sentencesOf('  \n ', 'en')).toEqual([]);
  });
});

describe('what makes a text hard', () => {
  it('finds long sentences with their number of words', () => {
    const long = `We ${'really '.repeat(LONG_SENTENCE)}go.`;
    expect(readingHints(`Short one. ${long}`, 'en').sentences).toEqual([
      { text: long, words: LONG_SENTENCE + 2 },
    ]);
    expect(readingHints('We meet at the quay at nine.', 'en')).toEqual({
      sentences: [],
      words: [],
    });
  });
  it('finds long words once each, by what is long in that language', () => {
    expect(
      readingHints('Transportation today. transportation tomorrow. Quay.', 'en').words,
    ).toEqual(['Transportation']);
    expect(readingHints('Samling vid busshållplatsen', 'sv').words).toEqual(['busshållplatsen']);
    expect(readingHints('Tapaamme satamassa', 'fi').words).toEqual([]);
  });
});
