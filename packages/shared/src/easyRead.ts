/**
 * Easy read (docs/plans/in-good-company.md, section 3): a text set one
 * sentence at a time, and, for whoever writes an easier version, what makes
 * it hard. Counted with the language's own rules for sentences and words; it
 * suggests and never refuses.
 */

/** More words than this is a long sentence, by the usual advice for easy reading. */
export const LONG_SENTENCE = 15;

/**
 * More letters than this is a long word. Languages that write compounds as
 * one word, or add endings, have longer ordinary words.
 */
const longWord: Record<string, number> = {
  ar: 9,
  de: 14,
  en: 11,
  es: 12,
  fa: 9,
  fi: 15,
  fr: 12,
  ru: 13,
  sv: 13,
  tr: 13,
};
const LONG_WORD = 12;

const language = (locale: string) => locale.toLowerCase().split('-')[0]!;

/** The sentences of a text, in order; a new line always ends one. */
export function sentencesOf(text: string, locale: string): string[] {
  const segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' });
  return text
    .split(/\n+/)
    .flatMap((line) => Array.from(segmenter.segment(line), (s) => s.segment.trim()))
    .filter(Boolean);
}

function wordsOf(text: string, locale: string): string[] {
  const segmenter = new Intl.Segmenter(locale, { granularity: 'word' });
  return Array.from(segmenter.segment(text))
    .filter((s) => s.isWordLike)
    .map((s) => s.segment);
}

export interface ReadingHints {
  /** Sentences with too many words, with how many. */
  sentences: { text: string; words: number }[];
  /** Long words, once each, as they were written first. */
  words: string[];
}

export function readingHints(text: string, locale: string): ReadingHints {
  const limit = longWord[language(locale)] ?? LONG_WORD;
  const sentences = sentencesOf(text, locale)
    .map((sentence) => ({ text: sentence, words: wordsOf(sentence, locale).length }))
    .filter((s) => s.words > LONG_SENTENCE);
  const words = new Map<string, string>();
  for (const word of wordsOf(text, locale)) {
    const key = word.toLocaleLowerCase(locale);
    if (Array.from(word).length > limit && !words.has(key)) words.set(key, word);
  }
  return { sentences, words: [...words.values()] };
}
