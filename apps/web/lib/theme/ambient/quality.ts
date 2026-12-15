/**
 * Keeps ambient effects inside their budget: under 2 ms of drawing per frame
 * (docs/05-design-system.md#performance-budgets). The particle count scales
 * with a quality factor that starts from the device tier and adapts to the
 * measured frame cost.
 */
export type DeviceTier = 'low' | 'mid' | 'high';

export const tierQuality: Record<DeviceTier, number> = { low: 0.4, mid: 0.7, high: 1 };

export function detectTier(nav: {
  hardwareConcurrency?: number;
  deviceMemory?: number;
}): DeviceTier {
  const cores = nav.hardwareConcurrency ?? 4;
  const memory = nav.deviceMemory ?? 4;
  if (cores <= 4 || memory <= 2) return 'low';
  if (cores <= 6 || memory <= 4) return 'mid';
  return 'high';
}

export class QualityController {
  private average: number;
  private overBudget = 0;
  private underBudget = 0;
  quality: number;

  constructor(
    private readonly max: number,
    private readonly budgetMs = 2,
    private readonly min = 0.2,
  ) {
    this.quality = max;
    this.average = budgetMs / 2;
  }

  /** The running average of the draw cost, in ms. */
  get averageMs(): number {
    return this.average;
  }

  /** Records one frame's draw cost and returns the quality to use next. */
  record(frameMs: number): number {
    this.average = this.average * 0.9 + frameMs * 0.1;
    if (this.average > this.budgetMs) {
      this.underBudget = 0;
      if (++this.overBudget >= 20) {
        this.quality = Math.max(this.min, this.quality * 0.8);
        this.overBudget = 0;
      }
    } else if (this.average < this.budgetMs / 2) {
      this.overBudget = 0;
      if (++this.underBudget >= 120) {
        this.quality = Math.min(this.max, this.quality * 1.1);
        this.underBudget = 0;
      }
    } else {
      this.overBudget = 0;
      this.underBudget = 0;
    }
    return this.quality;
  }
}
