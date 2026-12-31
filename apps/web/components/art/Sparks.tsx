import { cx } from '@/lib/cx';

/**
 * A burst of stars and confetti around whatever it is put in (styles/playful.css):
 * a step landing on the path, a heart given, a tap on an illustration. Drawn
 * once, with transforms alone; with reduced motion there is none.
 */
const colors = ['#FFC23D', '#F0507F', '#5B8DEF', '#34C48E', '#9F86F2', '#FF8A4C'];
const pieces = Array.from({ length: 14 }, (_, i) => ({
  angle: (i * 360) / 14 + (i % 2) * 9,
  color: colors[i % colors.length]!,
  far: i % 3 === 0 ? 1.25 : i % 3 === 1 ? 1 : 0.8,
  star: i % 2 === 0,
}));

export function Sparks({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx('sparks', className)}>
      {pieces.map((p) => (
        <i
          key={p.angle}
          data-star={p.star || undefined}
          style={{ '--a': `${p.angle}deg`, '--c': p.color, '--far': p.far } as React.CSSProperties}
        />
      ))}
    </span>
  );
}
