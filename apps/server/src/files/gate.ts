/**
 * Limits work that costs memory or disk in proportion to its size: at most
 * `maxJobs` at once, and at most `capacity` units (pixels, bytes) between
 * them. Jobs wait their turn in order; one larger than the whole capacity runs
 * on its own. `tryRun` refuses instead of waiting.
 *
 * Used for image decoding (a 60-megapixel photo takes about 500 MB to process)
 * and for video uploads' temporary space (docs/plans/security-review-2.md,
 * S25 and S26).
 */
export interface Gate {
  run<T>(weight: number, work: () => Promise<T>): Promise<T>;
  /** Runs `work` only if it can start now; otherwise resolves to `undefined` without running it. */
  tryRun<T>(weight: number, work: () => Promise<T>): Promise<T | undefined>;
  readonly stats: { running: number; used: number; waiting: number };
}

export function createGate({ maxJobs, capacity }: { maxJobs: number; capacity: number }): Gate {
  let running = 0;
  let used = 0;
  const queue: { weight: number; start: () => void }[] = [];

  const fits = (weight: number) =>
    running < maxJobs && (running === 0 || used + weight <= capacity);

  const pump = () => {
    while (queue.length && fits(queue[0]!.weight)) queue.shift()!.start();
  };

  async function exec<T>(weight: number, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } finally {
      running--;
      used -= weight;
      pump();
    }
  }

  const clamp = (weight: number) => Math.min(Math.max(weight, 0), capacity);

  return {
    run(weight, work) {
      const w = clamp(weight);
      return new Promise((resolve, reject) => {
        const start = () => {
          running++;
          used += w;
          exec(w, work).then(resolve, reject);
        };
        if (!queue.length && fits(w)) start();
        else queue.push({ weight: w, start });
      });
    },
    async tryRun(weight, work) {
      const w = clamp(weight);
      if (queue.length || !fits(w)) return undefined;
      running++;
      used += w;
      return exec(w, work);
    },
    get stats() {
      return { running, used, waiting: queue.length };
    },
  };
}
