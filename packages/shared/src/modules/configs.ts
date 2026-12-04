import { z } from 'zod';
import { eu14Allergens } from '../allergens';
import { translatableTextSchema } from '../schemas/common';
import { localIdSchema } from '../schemas/ids';

/**
 * Module config and choice schemas (docs/03-activity-modules.md). One schema,
 * two places: the organizer's editor validates with it, and Cloud Code
 * validates every save with it, so invalid config is never stored.
 */
const text = translatableTextSchema;
const line = (max = 120) => z.string().trim().min(1).max(max);
const phone = z
  .string()
  .trim()
  .min(3)
  .max(32)
  .regex(/^[+0-9 ()\-./]*$/, 'Use digits, spaces and + ( ) - only');

const unique = <T extends z.ZodType>(item: T, max: number) =>
  z
    .array(item)
    .max(max)
    .refine((list) => new Set(list).size === list.length, { message: 'Each value once' });

/** Ids of items in a list must be unique, so choices can point at them. */
const withUniqueIds = <T extends z.ZodType<{ id: string }>>(item: T, max: number) =>
  z
    .array(item)
    .max(max)
    .refine((list) => new Set(list.map((i) => i.id)).size === list.length, {
      message: 'Duplicate id',
    });

export const placeSchema = z.strictObject({
  name: line(120),
  address: z.string().trim().max(200).optional(),
});
export type Place = z.infer<typeof placeSchema>;

// --- Gathering point -------------------------------------------------------

export const gatheringConfigSchema = z.strictObject({
  instructions: text.optional(),
  organizerPhone: phone.optional(),
});
export type GatheringConfig = z.infer<typeof gatheringConfigSchema>;

// --- Transport (basic, no seat map) ----------------------------------------

export const transportModes = [
  'bus',
  'coach',
  'train',
  'ferry',
  'boat',
  'flight',
  'car',
  'other',
] as const;
export type TransportMode = (typeof transportModes)[number];

export const transportConfigSchema = z.strictObject({
  mode: z.enum(transportModes),
  operator: line(80).optional(),
  vehicle: line(40).optional(),
  from: placeSchema.optional(),
  to: placeSchema.optional(),
  bookingRef: line(60).optional(),
});
export type TransportConfig = z.infer<typeof transportConfigSchema>;

// --- Meal ------------------------------------------------------------------

export const dietLabels = [
  'vegetarian',
  'vegan',
  'halal',
  'kosher',
  'gluten_free',
  'lactose_free',
] as const;
export type DietLabel = (typeof dietLabels)[number];

export const dishSchema = z.strictObject({
  id: localIdSchema,
  name: text,
  description: text.optional(),
  allergens: unique(z.enum(eu14Allergens), 14).default([]),
  diets: unique(z.enum(dietLabels), 6).default([]),
  price: z.number().nonnegative().max(100_000).optional(),
});
export type Dish = z.infer<typeof dishSchema>;

export const courseSchema = z.strictObject({
  id: localIdSchema,
  title: text,
  dishes: withUniqueIds(dishSchema, 30).default([]),
});
export type Course = z.infer<typeof courseSchema>;

export const menuModes = ['set', 'choose', 'buffet'] as const;
export type MenuMode = (typeof menuModes)[number];
export const mealKinds = ['breakfast', 'lunch', 'dinner', 'fika', 'other'] as const;
export type MealKind = (typeof mealKinds)[number];

export const menuSchema = withUniqueIds(courseSchema, 10).refine(
  (courses) => {
    const ids = courses.flatMap((c) => c.dishes.map((d) => d.id));
    return new Set(ids).size === ids.length;
  },
  { message: 'Duplicate dish id' },
);

export const mealConfigSchema = z.strictObject({
  mealKind: z.enum(mealKinds).default('lunch'),
  restaurant: z
    .strictObject({
      name: line(120),
      phone: phone.optional(),
      email: z.email().max(200).optional(),
    })
    .optional(),
  menuMode: z.enum(menuModes).default('choose'),
  courses: menuSchema.default([]),
  askDrinks: z.boolean().default(false),
  kitchenNotes: z.boolean().default(true),
});
export type MealConfig = z.infer<typeof mealConfigSchema>;

/** What a member picks at a meal: one dish per course, and a drink preference if asked. */
export const mealChoiceSchema = z.strictObject({
  dishes: z.record(localIdSchema, localIdSchema).default({}),
  alcohol: z.enum(['yes', 'no']).optional(),
});
export type MealChoice = z.infer<typeof mealChoiceSchema>;

/** Checks a meal choice against the menu: every course chosen, every dish real. */
export function validateMealChoice(config: MealConfig, choice: MealChoice): string | null {
  if (config.menuMode === 'choose') {
    for (const course of config.courses) {
      if (course.dishes.length === 0) continue;
      const dishId = choice.dishes[course.id];
      if (!dishId) return `Choose a dish for every course`;
      if (!course.dishes.some((d) => d.id === dishId)) return 'That dish is not on the menu';
    }
    const known = new Set(config.courses.map((c) => c.id));
    if (Object.keys(choice.dishes).some((id) => !known.has(id))) return 'Unknown course';
  } else if (Object.keys(choice.dishes).length) {
    return 'This meal has no dish choice';
  }
  if (config.askDrinks && !choice.alcohol) return 'Choose a drink preference';
  if (!config.askDrinks && choice.alcohol) return 'This meal does not ask about drinks';
  return null;
}

/** Whether the menu asks the member for anything. */
export function mealNeedsChoice(config: MealConfig): boolean {
  return (
    (config.menuMode === 'choose' && config.courses.some((c) => c.dishes.length > 0)) ||
    config.askDrinks
  );
}

// --- Ticketed / spa --------------------------------------------------------

export const slotSchema = z.strictObject({
  id: localIdSchema,
  startAt: z.iso.datetime({ offset: true }),
  capacity: z.number().int().min(1).max(500),
  label: line(60).optional(),
});
export type Slot = z.infer<typeof slotSchema>;

export const ticketedConfigSchema = z.strictObject({
  venue: line(120).optional(),
  ticketInfo: text.optional(),
  groupTicketCode: line(120).optional(),
  whatToBring: z.array(text).max(20).default([]),
  slots: withUniqueIds(slotSchema, 50).default([]),
});
export type TicketedConfig = z.infer<typeof ticketedConfigSchema>;

export const slotChoiceSchema = z.strictObject({ slotId: localIdSchema });
export type SlotChoice = z.infer<typeof slotChoiceSchema>;

// --- Free time with pods ---------------------------------------------------

export const difficulties = ['easy', 'moderate', 'hard'] as const;

export const suggestionSchema = z.strictObject({
  id: localIdSchema,
  title: text,
  description: text.optional(),
  durationMinutes: z
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .optional(),
  difficulty: z.enum(difficulties).optional(),
  url: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .optional(),
  place: placeSchema.optional(),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

export const freeTimeConfigSchema = z.strictObject({
  suggestions: withUniqueIds(suggestionSchema, 30).default([]),
  memberPods: z.boolean().default(true),
});
export type FreeTimeConfig = z.infer<typeof freeTimeConfigSchema>;

// --- Briefing / safety -----------------------------------------------------

export const briefingConfigSchema = z.strictObject({
  body: text,
  requireAck: z.boolean().default(true),
  ackLabel: text.optional(),
});
export type BriefingConfig = z.infer<typeof briefingConfigSchema>;

// --- Custom block ----------------------------------------------------------

export const customConfigSchema = z.strictObject({
  body: text.optional(),
  checklist: z.array(text).max(20).default([]),
});
export type CustomConfig = z.infer<typeof customConfigSchema>;
