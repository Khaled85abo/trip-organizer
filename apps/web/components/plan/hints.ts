import {
  mealConfigSchema,
  mealNeedsChoice,
  transportConfigSchema,
  travelNeedsChoice,
  utcToZonedDate,
} from '@trip-organizer/shared';
import type { Timeline, TimelineActivity } from '@/lib/parse/timeline';

export type PlanHint = 'emptyMenu' | 'noDeadline' | 'noDeparture' | 'outsideTrip';

/** Validation hints (docs/04-features.md#timeline-builder-p2): gentle, never blocking. */
export function hintsFor(activity: TimelineActivity, trip: Timeline['trip']): PlanHint[] {
  const hints: PlanHint[] = [];
  if (activity.type === 'meal') {
    const config = mealConfigSchema.safeParse(activity.config);
    if (config.success) {
      if (config.data.menuMode === 'choose' && !config.data.courses.some((c) => c.dishes.length))
        hints.push('emptyMenu');
      if (mealNeedsChoice(config.data) && !activity.choiceDeadline) hints.push('noDeadline');
    }
  }
  if (activity.participation === 'opt_in' && !activity.choiceDeadline) hints.push('noDeadline');
  if (activity.type === 'transport') {
    const config = transportConfigSchema.safeParse(activity.config);
    if (config.success && travelNeedsChoice(config.data) && !activity.choiceDeadline)
      hints.push('noDeadline');
  }
  if (
    activity.type === 'transport' &&
    !(activity.config as { from?: unknown }).from &&
    !activity.location
  )
    hints.push('noDeparture');
  const day = utcToZonedDate(new Date(activity.startAt), trip.timeZone);
  const first = utcToZonedDate(new Date(trip.startDate), trip.timeZone);
  const last = utcToZonedDate(new Date(trip.endDate), trip.timeZone);
  if (day < first || day > last) hints.push('outsideTrip');
  return [...new Set(hints)];
}
