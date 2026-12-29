import { z } from 'zod';
import {
  briefingConfigSchema,
  customConfigSchema,
  freeTimeConfigSchema,
  gatheringConfigSchema,
  mealConfigSchema,
  ticketedConfigSchema,
  transportConfigSchema,
  enabledTravelWays,
  validateMealChoice,
} from '../modules/configs';
import { wifiSchema } from '../wifi';
import { participationValues } from '../modules/registry';
import { stepArts } from '../modules/steps';
import { translatableTextSchema } from './common';
import { activityFacilitiesSchema } from './facilities';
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
  /** The same in short sentences (docs/plans/in-good-company.md, section 3). */
  easyText: translatableTextSchema.optional(),
  startAt: instant,
  endAt: instant.optional(),
  allDay: z.boolean().default(false),
  location: activityLocationSchema.optional(),
  participation: z.enum(participationValues).default('everyone'),
  capacity: z.number().int().min(1).max(10_000).optional(),
  choiceDeadline: instant.optional(),
  status: z.enum(activityStatuses).default('planned'),
  /** The step's look, from the step gallery; the module's own art when omitted. */
  art: z.enum(stepArts).optional(),
  /** Access and health facilities at this step (docs/04-features.md#facilities-for-access-and-health). */
  facilities: activityFacilitiesSchema.optional(),
  /** The network there, for the group only (docs/plans/close-at-hand.md, section 4). */
  wifi: wifiSchema.optional(),
  /** Ask everyone to confirm this change (docs/plans/close-at-hand.md, section 2). */
  askConfirm: z.boolean().optional(),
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
    if (v.type === 'meal' && v.config.defaultChoice) {
      const problem = validateMealChoice(v.config, v.config.defaultChoice);
      if (problem)
        ctx.addIssue({ code: 'custom', message: problem, path: ['config', 'defaultChoice'] });
    }
    if (v.type === 'transport') {
      const travel = v.config.travel;
      if (!enabledTravelWays(v.config).length)
        ctx.addIssue({
          code: 'custom',
          message: 'Offer at least one way to travel',
          path: ['config', 'travel'],
        });
      if (travel.defaultWay && !travel[travel.defaultWay])
        ctx.addIssue({
          code: 'custom',
          message: 'The default must be one of the offered ways',
          path: ['config', 'travel', 'defaultWay'],
        });
    }
  });
export type SaveActivityInput = z.input<typeof saveActivityInputSchema>;
export type ActivityInput = z.infer<typeof saveActivityInputSchema>;

export const deleteActivityInputSchema = z.strictObject({ activityId: objectIdSchema });
