import type { StepCategory, StepKind } from '@trip-organizer/shared';

/** The illustration that stands for a whole group of steps. */
export const categoryArt: Record<StepCategory, StepKind['art']> = {
  travel: 'sailboat',
  food: 'meal',
  sights: 'castle',
  experiences: 'ferris',
  active: 'bike',
  outdoors: 'hiking',
  wellbeing: 'spa',
  together: 'party',
};
