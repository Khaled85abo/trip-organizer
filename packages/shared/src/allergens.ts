/**
 * The 14 allergens EU food law requires to be declared (Regulation 1169/2011,
 * Annex II). Codes are stable identifiers; labels live in the message files.
 */
export const eu14Allergens = [
  'cereals_gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soybeans',
  'milk',
  'tree_nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const;

export type AllergenCode = (typeof eu14Allergens)[number];

/** Allergy severities from docs/07-data-model.md#travelprofile. */
export const allergySeverities = ['allergy', 'severe'] as const;
export const intoleranceSeverities = ['preference', 'intolerance'] as const;
export type Severity = (typeof allergySeverities)[number] | (typeof intoleranceSeverities)[number];
