'use client';

import { motion } from 'motion/react';

/** A ring that fills as to-dos get done (docs/04-features.md#actions-hub-my-to-dos-p2). */
export function ProgressRing({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const share = total ? done / total : 1;
  return (
    <div role="img" aria-label={label} className="relative grid size-32 place-items-center">
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="10"
          className="stroke-surface-sunken"
        />
        <motion.circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className="stroke-accent"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - share) }}
        />
      </svg>
      <span aria-hidden className="font-display text-3xl tabular-nums">
        {done}/{total}
      </span>
    </div>
  );
}
