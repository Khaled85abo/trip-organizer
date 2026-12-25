import { z } from 'zod';
import { translatableTextSchema } from './common';
import { localIdSchema, objectIdSchema } from './ids';

/**
 * Actions: what a point asks of each member
 * (docs/03-activity-modules.md#actions-what-a-point-asks-of-you).
 * `upload` and `sign` arrive with the School trip pack in Phase 4.
 */
export const actionKinds = ['choose', 'acknowledge', 'rsvp', 'answer', 'upload', 'sign'] as const;
export type ActionKind = (typeof actionKinds)[number];

/** Kinds an organizer can add by hand in Phase 2. `choose` comes from modules. */
export const organizerActionKinds = ['acknowledge', 'rsvp', 'answer'] as const;
export type OrganizerActionKind = (typeof organizerActionKinds)[number];

/** Who an action asks: every travelling member, or only those taking part in its activity. */
export const actionAudiences = ['everyone', 'participants'] as const;
export type ActionAudience = (typeof actionAudiences)[number];

export const fallbackTypes = ['keep_open', 'default', 'decline'] as const;
export type FallbackType = (typeof fallbackTypes)[number];

export const responseStatuses = ['done', 'declined', 'defaulted'] as const;
export type ResponseStatus = (typeof responseStatuses)[number];

// --- answer: a short form --------------------------------------------------

export const answerFieldTypes = ['text', 'number', 'single', 'multi'] as const;

export const answerFieldSchema = z
  .strictObject({
    id: localIdSchema,
    label: translatableTextSchema,
    type: z.enum(answerFieldTypes),
    required: z.boolean().default(true),
    options: z
      .array(z.strictObject({ id: localIdSchema, label: translatableTextSchema }))
      .max(20)
      .optional(),
  })
  .refine((f) => (f.type === 'single' || f.type === 'multi') === Boolean(f.options?.length), {
    message: 'Choice questions need options; text and number questions have none',
    path: ['options'],
  });
export type AnswerField = z.infer<typeof answerFieldSchema>;

export const answerConfigSchema = z.strictObject({
  fields: z.array(answerFieldSchema).min(1).max(10),
});
export type AnswerConfig = z.infer<typeof answerConfigSchema>;

export const answerValueSchema = z.strictObject({
  answers: z.record(
    localIdSchema,
    z.union([z.string().trim().max(500), z.number().finite(), z.array(localIdSchema).max(20)]),
  ),
});
export type AnswerValue = z.infer<typeof answerValueSchema>;

/** Checks answers against the form: required fields filled, types and options right. */
export function validateAnswers(config: AnswerConfig, value: AnswerValue): string | null {
  const known = new Set(config.fields.map((f) => f.id));
  if (Object.keys(value.answers).some((id) => !known.has(id))) return 'Unknown question';
  for (const field of config.fields) {
    const answer = value.answers[field.id];
    const empty =
      answer === undefined || answer === '' || (Array.isArray(answer) && answer.length === 0);
    if (empty) {
      if (field.required) return 'Answer every required question';
      continue;
    }
    const options = new Set(field.options?.map((o) => o.id));
    switch (field.type) {
      case 'text':
        if (typeof answer !== 'string') return 'Expected text';
        break;
      case 'number':
        if (typeof answer !== 'number') return 'Expected a number';
        break;
      case 'single':
        if (typeof answer !== 'string' || !options.has(answer)) return 'Pick one of the options';
        break;
      case 'multi':
        if (!Array.isArray(answer) || answer.some((a) => !options.has(a)))
          return 'Pick from the options';
        break;
    }
  }
  return null;
}

// --- rsvp and acknowledge --------------------------------------------------

export const rsvpAnswers = ['yes', 'no'] as const;
export const rsvpValueSchema = z.strictObject({ answer: z.enum(rsvpAnswers) });
export type RsvpValue = z.infer<typeof rsvpValueSchema>;

export const acknowledgeValueSchema = z.strictObject({});

// --- fallback --------------------------------------------------------------

/**
 * What happens at the deadline. A default value goes only with the `default`
 * fallback, and stays small: any JSON used to be kept on an Action every
 * member reads (docs/plans/security-review-2.md, S46).
 */
export const fallbackSchema = z
  .strictObject({
    type: z.enum(fallbackTypes).default('keep_open'),
    defaultValue: z.record(z.string().max(64), z.unknown()).optional(),
  })
  .refine((f) => f.defaultValue === undefined || f.type === 'default', {
    message: 'A default value goes with the default fallback only',
    path: ['defaultValue'],
  })
  .refine((f) => f.defaultValue === undefined || JSON.stringify(f.defaultValue).length <= 4096, {
    message: 'The default value is too large',
    path: ['defaultValue'],
  });
export type Fallback = z.infer<typeof fallbackSchema>;

// --- organizer input -------------------------------------------------------

export const saveActionInputSchema = z
  .strictObject({
    tripId: objectIdSchema,
    activityId: objectIdSchema.optional(),
    actionId: objectIdSchema.optional(),
    kind: z.enum(organizerActionKinds),
    title: translatableTextSchema,
    body: translatableTextSchema.optional(),
    required: z.boolean().default(true),
    deadline: z.iso.datetime({ offset: true }).optional(),
    audience: z.enum(actionAudiences).default('everyone'),
    fallback: fallbackSchema.default({ type: 'keep_open' }),
    config: answerConfigSchema.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'answer' && !v.config)
      ctx.addIssue({ code: 'custom', message: 'Add at least one question', path: ['config'] });
    if (v.kind !== 'answer' && v.config)
      ctx.addIssue({ code: 'custom', message: 'Only questions have a form', path: ['config'] });
    if (v.fallback.type === 'default') {
      const ok = v.kind === 'rsvp' && rsvpValueSchema.safeParse(v.fallback.defaultValue).success;
      if (!ok)
        ctx.addIssue({
          code: 'custom',
          message: 'A default answer is only possible for yes/no questions',
          path: ['fallback'],
        });
    }
  });
export type SaveActionInput = z.input<typeof saveActionInputSchema>;

export const completeActionInputSchema = z.strictObject({
  actionId: objectIdSchema,
  value: z.record(z.string(), z.unknown()).default({}),
  /** Organizers may respond on a member's behalf; the response is flagged and logged. */
  onBehalfOf: objectIdSchema.optional(),
});
export type CompleteActionInput = z.input<typeof completeActionInputSchema>;

export const saveChoiceInputSchema = z.strictObject({
  activityId: objectIdSchema,
  value: z.record(z.string(), z.unknown()),
  note: z.string().trim().max(300).optional(),
  onBehalfOf: objectIdSchema.optional(),
});
export type SaveChoiceInput = z.input<typeof saveChoiceInputSchema>;
