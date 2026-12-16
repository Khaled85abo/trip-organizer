'use client';

import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useRef, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';

/**
 * Chapters are swiped like the Journey's days (docs/plans/guide.md, 3.1): the
 * page follows the finger sideways and, let go far or fast enough, slides on
 * to the next or the previous chapter; otherwise it springs back. Vertical
 * scrolling stays the browser's. Mirrored in RTL. Under reduced motion the
 * links below do the work and the page does not move.
 */
export function ChapterSwipe({
  previous,
  next,
  children,
}: {
  previous: string | null;
  next: string | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const reduced = useReducedMotionPreference();
  const x = useMotionValue(0);
  const opacity = useTransform(x, [-240, 0, 240], [0.6, 1, 0.6]);
  const start = useRef<{ x: number; y: number; t: number; axis: 'x' | 'y' | null } | null>(null);

  if (reduced) return <>{children}</>;

  const rtl = () => document.documentElement.dir === 'rtl';

  return (
    <motion.div
      style={{ x, opacity, touchAction: 'pan-y' }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return;
        start.current = { x: e.clientX, y: e.clientY, t: performance.now(), axis: null };
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        const dx = e.clientX - s.x;
        const dy = e.clientY - s.y;
        if (!s.axis && Math.hypot(dx, dy) > 10) s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (s.axis !== 'x') return;
        // Toward a missing chapter, the page only gives a little.
        const forward = rtl() ? dx > 0 : dx < 0;
        const target = forward ? next : previous;
        x.set(target ? dx : dx * 0.25);
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || s.axis !== 'x') return;
        const dx = e.clientX - s.x;
        const speed = Math.abs(dx) / Math.max(1, performance.now() - s.t);
        const forward = rtl() ? dx > 0 : dx < 0;
        const target = forward ? next : previous;
        const far = Math.abs(dx) > window.innerWidth * 0.28 || speed > 0.6;
        if (target && far) {
          void animate(x, Math.sign(dx) * window.innerWidth, { duration: 0.25 }).then(() => {
            router.push(target);
          });
        } else {
          void animate(x, 0, { type: 'spring', stiffness: 420, damping: 36 });
        }
      }}
      onPointerCancel={() => {
        start.current = null;
        void animate(x, 0, { type: 'spring', stiffness: 420, damping: 36 });
      }}
    >
      {children}
    </motion.div>
  );
}
