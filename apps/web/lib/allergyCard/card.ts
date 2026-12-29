import type { Language, TravelProfile } from '@trip-organizer/shared';
import { cardPhrases } from './phrases';

/**
 * What the allergy card says, in one language (docs/plans/day-companions.md,
 * section 2): the most dangerous first, then the rest, then the diet. Free
 * text the member wrote (an intolerance's own name, the diet note) stays in
 * their words, since nothing here can translate it.
 */
export interface CardEntry {
  key: string;
  name: string;
  line: string;
  severe: boolean;
}

export interface CardText {
  title: string;
  intro: string;
  entries: CardEntry[];
  pen: string | null;
  diet: string | null;
  /** The member's own note on their diet, untranslated. */
  note: string | null;
  check: string;
  thanks: string;
}

export type CardProfile = Pick<TravelProfile, 'allergies' | 'intolerances' | 'dietType'> & {
  dietNote?: string;
};

const rank = { severe: 0, allergy: 1, intolerance: 2, preference: 3 } as const;

export function buildCard(
  profile: CardProfile | null | undefined,
  lang: Language,
): CardText | null {
  if (!profile) return null;
  const p = cardPhrases[lang];
  const entries: (CardEntry & { rank: number })[] = [
    ...profile.allergies.map((a) => ({
      key: a.code,
      name: p.allergens[a.code],
      line: p[a.severity],
      severe: a.severity === 'severe',
      rank: rank[a.severity],
    })),
    ...profile.intolerances.flatMap((i, n) => {
      const name = i.code ? p.allergens[i.code] : i.label;
      if (!name) return [];
      return [
        {
          key: i.code ?? `own-${n}`,
          name,
          line: p[i.severity],
          severe: false,
          rank: rank[i.severity],
        },
      ];
    }),
  ];
  entries.sort((a, b) => a.rank - b.rank);
  const diet =
    profile.dietType !== 'none' && profile.dietType !== 'other' ? p.diets[profile.dietType] : null;
  const note = profile.dietNote?.trim() || null;
  if (!entries.length && !diet && !note) return null;
  return {
    title: profile.allergies.length || profile.intolerances.length ? p.titleAllergy : p.titleDiet,
    intro: p.intro,
    entries: entries.map(({ rank: _rank, ...e }) => e),
    pen: profile.allergies.some((a) => a.adrenalinePen) ? p.pen : null,
    diet,
    note,
    check: p.check,
    thanks: p.thanks,
  };
}
