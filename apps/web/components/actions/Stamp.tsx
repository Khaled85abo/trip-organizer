'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

/** The "done" stamp that lands on a completed action (docs/05-design-system.md#signature-moments). */
export function Stamp({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ scale: 1.6, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: -4, opacity: 1 }}
      className="inline-flex items-center gap-2 rounded-control border-2 border-success px-3 py-1.5 text-sm font-bold uppercase tracking-wide text-success"
    >
      {children}
    </motion.div>
  );
}
