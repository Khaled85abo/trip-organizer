import { describe, expect, it } from 'vitest';
import { matchQuestions, searchQuestions, wordsOf } from './match';

const q = (question: string, answer = '—') => ({ question, answer });
const list = [
  q('Are there towels at the spa?', 'Yes, two each.'),
  q('When does the bus leave on Saturday?', '08:00 from the hotel.'),
  q('Finns det handdukar på spaet?', 'Ja.'),
  q('هل توجد مناشف في السبا؟', 'نعم.'),
  q('Есть ли полотенца в спа?', 'Да.'),
];
const first = (text: string) => matchQuestions(text, list)[0]?.question;

describe('matching the trip’s questions', () => {
  it('finds a question by its subject, endings and accents aside', () => {
    expect(first('do we need to bring a towel?')).toBe(list[0]!.question);
    expect(first('Behöver jag ta med handduk')).toBe(list[2]!.question);
    expect(first('هل المناشف موجودة؟')).toBe(list[3]!.question);
    expect(first('нужно ли брать полотенце')).toBe(list[4]!.question);
    expect(first('what time is the bus')).toBe(list[1]!.question);
  });

  it('stays quiet for common words, other subjects, and a word in a long message', () => {
    expect(matchQuestions('when is it and where are we', list)).toEqual([]);
    expect(matchQuestions('my phone charger broke', list)).toEqual([]);
    expect(
      matchQuestions('I lost my blue jacket yesterday evening near the harbour bus stop', list),
    ).toEqual([]);
    expect(matchQuestions('', list)).toEqual([]);
  });

  it('suggests two at most', () => {
    const many = ['Spa towels?', 'Towels for the beach?', 'Do towels cost extra?'].map((x) => q(x));
    expect(matchQuestions('towels', many)).toHaveLength(2);
  });

  it('folds Arabic and Persian letter forms', () => {
    expect(wordsOf('الحافلة')).toEqual(wordsOf('حافله'));
    expect(wordsOf('کتاب')).toEqual(wordsOf('كتاب'));
  });

  it('searches question and answer, by the start of a word too', () => {
    expect(searchQuestions('hot', list).map((x) => x.question)).toEqual([list[1]!.question]);
    expect(searchQuestions('  ', list)).toHaveLength(list.length);
  });
});
