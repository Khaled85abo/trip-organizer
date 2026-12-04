'use client';

import { useEffect, useRef } from 'react';
import type { CelebrationParticle } from '@trip-organizer/shared';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';
import { useTheme } from '@/lib/theme/ThemeContext';

const glyphs: Record<CelebrationParticle, string> = {
  confetti: '■',
  bubble: '○',
  sailboat: '⛵',
  star: '✦',
  snowflake: '❄',
  petal: '✿',
  leaf: '🍂',
};

/**
 * The theme's celebration (docs/05-design-system.md#signature-moments): a
 * short burst of the theme's own particles (bubbles and sailboats, stars and
 * snowflakes). Decorative, so hidden from assistive tech; skipped under
 * reduced motion, where the message alone marks the moment.
 */
export function Celebration({ play }: { play: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotionPreference();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = ref.current;
    if (!play || reduced || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    const styles = getComputedStyle(canvas);
    const colors = [
      styles.getPropertyValue('--color-accent'),
      styles.getPropertyValue('--color-primary'),
      styles.getPropertyValue('--color-success'),
    ].map((c) => c.trim() || '#888');
    const kinds = theme.celebration.particles;
    const particles = Array.from({ length: 70 }, (_, i) => ({
      x: width / 2,
      y: height * 0.35,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 9 - 3,
      size: 12 + Math.random() * 14,
      spin: (Math.random() - 0.5) * 0.2,
      angle: Math.random() * Math.PI,
      glyph: glyphs[kinds[i % kinds.length]!],
      color: colors[i % colors.length]!,
    }));
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = now - start;
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = Math.max(0, 1 - t / 2600);
      for (const p of particles) {
        p.vy += 0.18;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.font = `${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(p.glyph, 0, 0);
        ctx.restore();
      }
      if (t < 2600) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [play, reduced, theme]);

  return (
    <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 size-full" />
  );
}
