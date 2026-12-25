'use client';

import { motion } from 'motion/react';
import { ModuleArt, type ArtKind } from '@/components/art/ModuleArt';
import { cx } from '@/lib/cx';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';

/** A stable small tilt for a stamp, from its step, so it never changes between visits. */
export function stampTilt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 17) - 8) * 0.9;
}

/**
 * A step's illustration pressed like an ink stamp (docs/plans/day-companions.md,
 * section 8): a double ring with the date and the place around it, the art
 * in one ink colour, slightly crooked. It lands with a soft thump the first
 * time it is shown; under reduced motion it simply appears.
 */
export function InkStamp({
  id,
  art,
  date,
  place,
  rare,
  fresh,
  className,
}: {
  id: string;
  art: ArtKind;
  date: string;
  place: string | null;
  rare?: boolean;
  /** Just stamped: play the landing. */
  fresh?: boolean;
  className?: string;
}) {
  const reduced = useReducedMotionPreference();
  const tilt = stampTilt(id);
  const ink = rare ? '#b8860b' : 'var(--color-primary)';
  const ringId = `stamp-ring-${id}`;
  return (
    <motion.div
      initial={fresh && !reduced ? { scale: 1.6, opacity: 0, rotate: tilt - 12 } : false}
      animate={{ scale: 1, opacity: 1, rotate: tilt }}
      transition={{ type: 'spring', stiffness: 520, damping: 18, mass: 0.8 }}
      className={cx('relative aspect-square', className)}
      style={{ color: ink }}
    >
      <svg viewBox="0 0 120 120" aria-hidden className="absolute inset-0 size-full">
        <defs>
          <path id={ringId} d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
        </defs>
        <circle
          cx="60"
          cy="60"
          r="56"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          opacity="0.85"
        />
        <circle
          cx="60"
          cy="60"
          r="38"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity="0.7"
        />
        <text fontSize="9" fontWeight="800" letterSpacing="1.5" fill="currentColor" opacity="0.9">
          <textPath href={`#${ringId}`} startOffset="2%">
            {`${date}${place ? ` · ${place}` : ''}`.toUpperCase().slice(0, 44)}
          </textPath>
        </text>
      </svg>
      <div
        className="absolute inset-[24%] [filter:grayscale(1)_contrast(1.4)] opacity-80 mix-blend-multiply dark:mix-blend-screen"
        style={{ maskImage: 'radial-gradient(circle, #000 62%, transparent 75%)' }}
      >
        <ModuleArt kind={art} className="size-full" />
      </div>
      <div
        aria-hidden
        className="absolute inset-[24%] rounded-full opacity-35 mix-blend-color"
        style={{ background: ink }}
      />
    </motion.div>
  );
}
