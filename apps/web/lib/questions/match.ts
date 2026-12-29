/**
 * Finding the trip's questions that answer what a member is typing or
 * searching for (docs/plans/quiet-helpers.md, section 3). It runs on the
 * phone, in any of the app's languages: words are folded for case, accents
 * and Arabic letter forms, common short words are ignored, and endings are
 * forgiven ("towel" finds "towels", "handduk" finds "handdukar"). Pure.
 */
export interface Answered {
  question: string;
  answer: string;
}

/** Words that say nothing about the subject, folded, in the app's languages. */
const COMMON = new Set(
  // English, Swedish, Finnish
  (
    'the and are for you can what when where how there this that have has with our will does was ' +
    'och att det som for med har kan vad nar var hur ska finns den ett vi till jag ar pa ' +
    'mika mita missa milloin miten onko voiko tama meilla ja kun ' +
    // French, German, Turkish, Spanish
    'les des une est que qui quoi quand comment avec pour dans avons faut sont ' +
    'der die das und ist wann was wie gibt ein eine wir mit fur kann man sind ' +
    'bir icin var nerede nasil mi kadar olarak ' +
    'los las una que cual cuando donde como hay con para por esta ' +
    // Russian
    'что как где когда есть для это нам или мне можно будет ' +
    // Arabic, Persian
    'هل ما ماذا متي اين كيف في من الي علي هناك مع هذا ' +
    'ايا چه كي كجا چطور است در از به با براي هست'
  ).split(' '),
);

/** One spelling for the forms a word is typed in: `Handdukar` → `handdukar`, `أين` → `اين`. */
export function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\p{M}\u0640]/gu, '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىیي]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه');
}

/** The words of a text worth matching, folded, without the Arabic article. */
export function wordsOf(text: string): string[] {
  const words = fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .map((w) => (/^ال\p{L}{3,}$/u.test(w) ? w.slice(2) : w))
    .filter((w) => w.length > 2 && !COMMON.has(w));
  return [...new Set(words)];
}

/** The same word, endings aside: a shared beginning of four letters, all but the last few. */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 4) return false;
  let shared = 0;
  while (shared < short && a[shared] === b[shared]) shared += 1;
  return shared >= Math.max(4, short - 2) && Math.max(a.length, b.length) - shared <= 4;
}

/**
 * The questions that match, best first. A word found in the question counts
 * whole, in the answer half; together they must cover a third of what was
 * typed and amount to at least one word.
 */
export function matchQuestions<Q extends Answered>(text: string, questions: Q[], limit = 2): Q[] {
  const typed = wordsOf(text);
  if (!typed.length) return [];
  return questions
    .map((q, i) => {
      const inQuestion = wordsOf(q.question);
      const inAnswer = wordsOf(q.answer);
      const score = typed.reduce(
        (n, w) =>
          n +
          (inQuestion.some((x) => sameWord(w, x))
            ? 1
            : inAnswer.some((x) => sameWord(w, x))
              ? 0.5
              : 0),
        0,
      );
      return { q, i, score };
    })
    .filter(({ score }) => score >= 1 && score / typed.length >= 1 / 3)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map(({ q }) => q);
}

/** The search on the questions' page: every typed word, or the start of one, somewhere in it. */
export function searchQuestions<Q extends Answered>(text: string, questions: Q[]): Q[] {
  const typed = fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!typed.length) return questions;
  return questions.filter((q) => {
    const all = fold(`${q.question} ${q.answer}`);
    return typed.every((w) => all.includes(w));
  });
}
