import { z } from 'zod';
import {
  briefingConfigSchema,
  customConfigSchema,
  freeTimeConfigSchema,
  gatheringConfigSchema,
  mealConfigSchema,
  ticketedConfigSchema,
  transportConfigSchema,
} from '../modules/configs';
import { participationValues } from '../modules/registry';
import { translatableTextSchema } from './common';
import { geoPointSchema } from './geo';
import { objectIdSchema } from './ids';

export const activityLocationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().max(200).optional(),
  directionsNote: z.string().trim().max(300).optional(),
  /** Set when the organizer picks the place from search (Phase 3: map, weather, "leave in"). */
  geo: geoPointSchema.optional(),
});
export type ActivityLocation = z.infer<typeof activityLocationSchema>;

export const activityStatuses = ['planned', 'cancelled'] as const;
export type ActivityStatus = (typeof activityStatuses)[number];

const instant = z.iso.datetime({ offset: true });

const base = z.strictObject({
  tripId: objectIdSchema,
  activityId: objectIdSchema.optional(),
  title: translatableTextSchema,
  description: translatableTextSchema.optional(),
  startAt: instant,
  endAt: instant.optional(),
  allDay: z.boolean().default(false),
  location: activityLocationSchema.optional(),
  participation: z.enum(participationValues).default('everyone'),
  capacity: z.number().int().min(1).max(10_000).optional(),
  choiceDeadline: instant.optional(),
  status: z.enum(activityStatuses).default('planned'),
});

/**
 * Input of the `saveActivity` Cloud function: the shared fields plus the
 * module's own config, chosen by `type`.
 */
export const saveActivityInputSchema = z
  .discriminatedUnion('type', [
    base.extend({ type: z.literal('gathering'), config: gatheringConfigSchema }),
    base.extend({ type: z.literal('transport'), config: transportConfigSchema }),
    base.extend({ type: z.literal('meal'), config: mealConfigSchema }),
    base.extend({ type: z.literal('ticketed'), config: ticketedConfigSchema }),
    base.extend({ type: z.literal('free_time'), config: freeTimeConfigSchema }),
    base.extend({ type: z.literal('briefing'), config: briefingConfigSchema }),
    base.extend({ type: z.literal('custom'), config: customConfigSchema }),
  ])
  .superRefine((v, ctx) => {
    if (v.endAt && Date.parse(v.endAt) < Date.parse(v.startAt))
      ctx.addIssue({ code: 'custom', message: 'Ends before it starts', path: ['endAt'] });
    if (v.choiceDeadline && Date.parse(v.choiceDeadline) > Date.parse(v.startAt))
      ctx.addIssue({
        code: 'custom',
        message: 'Choices must close before the activity starts',
        path: ['choiceDeadline'],
      });
  });
export type SaveActivityInput = z.input<typeof saveActivityInputSchema>;
export type ActivityInput = z.infer<typeof saveActivityInputSchema>;

export const deleteActivityInputSchema = z.strictObject({ activityId: objectIdSchema });
