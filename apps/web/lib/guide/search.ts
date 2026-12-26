import type { GuideHeading } from './content';

/** What the search knows of a topic. */
export interface GuideEntry {
  href: string;
  role: string;
  title: string;
  summary: string;
  headings: GuideHeading[];
  /** The other words of the topic, each once, already normalized (`wordsOf`). */
  words: string;
}

export interface GuideHit {
  entry: GuideEntry;
  /** The heading the words were found in, to go straight to it. */
  heading: GuideHeading | null;
}

/**
 * Forgiving about how a word is typed: case, accents, Turkish dotless ı, the
 * Arabic and Persian forms of a letter, the joiners inside Persian words.
 */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\u0640|\u200c|\u200d|\u00ad/g, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[’‘]/g, "'");
}

const split = (text: string) => normalize(text).split(/[^\p{L}\p{N}]+/u);

/** The different words of a text, normalized, for `GuideEntry.words`. */
export function wordsOf(text: string): string {
  return [...new Set(split(text).filter((word) => word.length > 1))].join(' ');
}

/** The topics where every word of the query is found, the closest first. */
export function searchGuide(entries: readonly GuideEntry[], query: string): GuideHit[] {
  const words = split(query).filter(Boolean);
  if (!words.length) return [];
  return entries
    .map((entry) => {
      const title = normalize(entry.title);
      const summary = normalize(entry.summary);
      const role = normalize(entry.role);
      const headings = entry.headings.map((h) => normalize(h.text));
      let score = 0;
      for (const word of words) {
        if (title.split(' ').some((part) => part.startsWith(word))) score += 12;
        else if (title.includes(word)) score += 9;
        else if (headings.some((h) => h.includes(word))) score += 6;
        else if (summary.includes(word)) score += 4;
        else if (role.includes(word) || entry.words.includes(word)) score += 1;
        else return null;
      }
      // Only when the title did not say it already.
      const at = words.some((word) => title.includes(word))
        ? -1
        : headings.findIndex((h) => words.every((word) => h.includes(word)));
      return { entry, heading: at < 0 ? null : entry.headings[at]!, score };
    })
    .filter((hit) => hit !== null)
    .sort((a, b) => b.score - a.score)
    .map(({ entry, heading }) => ({ entry, heading }));
}
