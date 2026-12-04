import { z } from 'zod';
import { objectIdSchema } from './ids';

/** Pods: small self-organized groups during free time (docs/03-activity-modules.md#6--free-time-your-own-time). */
export const savePodInputSchema = z.strictObject({
  activityId: objectIdSchema,
  podId: objectIdSchema.optional(),
  title: z.string().trim().min(1).max(80),
  emoji: z.string().max(16).optional(),
  description: z.string().trim().max(500).optional(),
  startAt: z.iso.datetime({ offset: true }).optional(),
  meetingPoint: z.string().trim().max(160).optional(),
  capacity: z.number().int().min(2).max(200).optional(),
  fromSuggestion: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,40}$/)
    .optional(),
});
export type SavePodInput = z.input<typeof savePodInputSchema>;

export const podMemberStatuses = ['in', 'waitlist'] as const;
export type PodMemberStatus = (typeof podMemberStatuses)[number];
