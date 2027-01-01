import type { AllergenCode, Severity } from './allergens';
import type { DietLabel } from './modules/configs';
import type { DietType, ProfileSnapshot } from './schemas/profile';

/**
 * Dish conflicts (docs/03-activity-modules.md#3--meal-lunch-breakfast-fika):
 * a member's profile checked against a dish's allergen tags and diet labels.
 * The app supports communicating needs; it never replaces confirming severe
 * allergies with staff (docs/08-privacy-and-security.md#safety-disclaimer).
 */
export type Conflict =
  | { kind: 'allergen'; code: AllergenCode; severity: Severity; adrenalinePen?: boolean }
  | { kind: 'diet'; diet: DietType };

export interface DishTags {
  allergens: readonly AllergenCode[];
  diets: readonly DietLabel[];
}

const seafood: AllergenCode[] = ['fish', 'crustaceans', 'molluscs'];

/** Which dish labels satisfy a diet. `other` and `none` are never checked automatically. */
const dietSatisfiedBy: Partial<Record<DietType, DietLabel[]>> = {
  vegetarian: ['vegetarian', 'vegan'],
  vegan: ['vegan'],
  pescetarian: ['vegetarian', 'vegan'],
  halal: ['halal', 'vegetarian', 'vegan'],
  kosher: ['kosher'],
};

export function dishConflicts(
  dish: DishTags,
  profile: Partial<ProfileSnapshot> | null | undefined,
): Conflict[] {
  if (!profile) return [];
  const conflicts: Conflict[] = [];
  const allergens = new Set(dish.allergens);

  for (const allergy of profile.allergies ?? []) {
    if (allergens.has(allergy.code)) {
      conflicts.push({
        kind: 'allergen',
        code: allergy.code,
        severity: allergy.severity,
        ...(allergy.adrenalinePen ? { adrenalinePen: true } : {}),
      });
    }
  }
  for (const intolerance of profile.intolerances ?? []) {
    if (!intolerance.code || !allergens.has(intolerance.code)) continue;
    // A lactose-free dish still contains milk protein: it only settles an intolerance.
    if (intolerance.code === 'milk' && dish.diets.includes('lactose_free')) continue;
    if (conflicts.some((c) => c.kind === 'allergen' && c.code === intolerance.code)) continue;
    conflicts.push({ kind: 'allergen', code: intolerance.code, severity: intolerance.severity });
  }

  const diet = profile.dietType;
  const accepted = diet ? dietSatisfiedBy[diet] : undefined;
  if (diet && accepted && !accepted.some((label) => dish.diets.includes(label))) {
    const pescetarianSeafood =
      diet === 'pescetarian' && dish.allergens.some((a) => seafood.includes(a));
    if (!pescetarianSeafood) conflicts.push({ kind: 'diet', diet });
  }
  return conflicts.sort((a, b) => conflictWeight(b) - conflictWeight(a));
}

const severityWeight: Record<Severity, number> = {
  preference: 1,
  intolerance: 2,
  allergy: 3,
  severe: 4,
};

function conflictWeight(conflict: Conflict): number {
  return conflict.kind === 'diet' ? 1 : severityWeight[conflict.severity];
}

/** 0 when the dish is fine, up to 4 for a severe allergy. */
export function conflictRank(conflicts: readonly Conflict[]): number {
  return conflicts.reduce((max, c) => Math.max(max, conflictWeight(c)), 0);
}

/**
 * Whether someone finds a dish in every course that has any (I12). Null when
 * the menu names no dish: then nobody can tell.
 */
export function menuSuits(
  courses: readonly { dishes: readonly DishTags[] }[],
  profile: Partial<ProfileSnapshot>,
): boolean | null {
  const served = courses.filter((c) => c.dishes.length > 0);
  if (!served.length) return null;
  return served.every((c) => c.dishes.some((d) => dishConflicts(d, profile).length === 0));
}

/** Dishes in menu order, with conflicting ones moved last (worst last). Stable. */
export function sortBySafety<T extends DishTags>(
  dishes: readonly T[],
  profile: Partial<ProfileSnapshot> | null | undefined,
): { dish: T; conflicts: Conflict[] }[] {
  return dishes
    .map((dish, index) => ({ dish, conflicts: dishConflicts(dish, profile), index }))
    .sort((a, b) => conflictRank(a.conflicts) - conflictRank(b.conflicts) || a.index - b.index)
    .map(({ dish, conflicts }) => ({ dish, conflicts }));
}

/** The highest severity a member has listed, for kitchen flags and the emergency card. */
export function worstSeverity(profile: Partial<ProfileSnapshot> | null | undefined) {
  let worst: Severity | null = null;
  for (const s of [
    ...(profile?.allergies ?? []).map((a) => a.severity),
    ...(profile?.intolerances ?? []).map((i) => i.severity),
  ]) {
    if (!worst || severityWeight[s] > severityWeight[worst]) worst = s;
  }
  return worst;
}
