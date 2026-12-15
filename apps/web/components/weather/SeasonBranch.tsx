import type { Season } from '@trip-organizer/shared';

/**
 * The season's branch in the top-start corner of the scene
 * (docs/plans/weather-scenes.md, 3.2 and 5.2): cherry blossom in spring,
 * green leaves in summer, orange leaves in autumn, frost in winter. Drawn in
 * code until painted branches arrive; the same shapes every time (a seeded
 * sequence), glossy like the app's other art. It sways (weather.css): gently
 * in calm weather, in gusts when windy; still under reduced motion; dimmed at
 * night; mirrored in RTL.
 */
const W = 600;
const H = 800;

type Pt = [number, number];

/** One decimal: the server and the browser print the same numbers (no hydration mismatch). */
const n = (v: number) => Math.round(v * 10) / 10;

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  return [0, 1].map(
    (i) =>
      u * u * u * p0[i]! + 3 * u * u * t * p1[i]! + 3 * u * t * t * p2[i]! + t * t * t * p3[i]!,
  ) as Pt;
}

/** A limb as a filled, tapering shape along a cubic curve. */
function limb(p: [Pt, Pt, Pt, Pt], from: number, to: number) {
  const steps = 24;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const points: { at: Pt; angle: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = cubic(...p, t);
    const b = cubic(...p, Math.min(1, t + 0.01));
    const c = cubic(...p, Math.max(0, t - 0.01));
    const angle = Math.atan2(b[1] - c[1], b[0] - c[0]);
    const w = (from + (to - from) * t) / 2;
    left.push([a[0] - Math.sin(angle) * w, a[1] + Math.cos(angle) * w]);
    right.push([a[0] + Math.sin(angle) * w, a[1] - Math.cos(angle) * w]);
    points.push({ at: a, angle });
  }
  const d = `M${[...left, ...right.reverse()].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
  return { d, points };
}

interface Geometry {
  limbs: string[];
  /** Where leaves or blossoms sit: position, direction (radians), size. */
  spots: { at: Pt; angle: number; size: number; tone: number }[];
  /** The top edges of the limbs, for snow. */
  ridges: string[];
}

function geometry(): Geometry {
  const rand = seeded(7);
  const main = limb(
    [
      [-30, -20],
      [140, 30],
      [250, 110],
      [400, 300],
    ],
    44,
    6,
  );
  const limbs = [main.d];
  const ridges: string[] = [];
  const spots: Geometry['spots'] = [];
  const ridge = (pts: { at: Pt; angle: number }[], width: (t: number) => number) =>
    `M${pts
      .map(({ at, angle }, i) => {
        const w = width(i / (pts.length - 1)) / 2;
        return `${(at[0] + Math.sin(angle) * w).toFixed(1)} ${(at[1] - Math.cos(angle) * w).toFixed(1)}`;
      })
      .join('L')}`;
  ridges.push(ridge(main.points.slice(2), (t) => 44 + (6 - 44) * (0.08 + t * 0.92)));

  const twigs: [number, number, number][] = [
    [0.22, 1, 120],
    [0.28, -1, 150],
    [0.42, 1, 170],
    [0.5, -1, 120],
    [0.56, -1, 140],
    [0.7, 1, 150],
    [0.82, -1, 110],
    [0.92, 1, 90],
  ];
  const along = (pts: { at: Pt; angle: number }[], from: number, count: number, scale: number) => {
    for (let i = 0; i < count; i++) {
      const t = from + ((1 - from) * (i + rand() * 0.6)) / count;
      const { at, angle } = pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]!;
      const side = i % 2 ? 1 : -1;
      spots.push({
        at,
        angle: angle + side * (0.6 + rand() * 0.5),
        size: scale * (0.75 + rand() * 0.5),
        tone: Math.floor(rand() * 3),
      });
    }
  };
  for (const [t, side, length] of twigs) {
    const { at, angle } = main.points[Math.round(t * 24)]!;
    const out = angle + side * 0.9;
    const end: Pt = [at[0] + Math.cos(out) * length, at[1] + Math.sin(out) * length];
    const bend: Pt = [
      at[0] + Math.cos(angle + side * 0.4) * length * 0.5,
      at[1] + Math.sin(angle + side * 0.4) * length * 0.5,
    ];
    const twig = limb([at, bend, bend, end], 12 * (1 - t) + 6, 2.5);
    limbs.push(twig.d);
    ridges.push(
      ridge(twig.points.slice(3), (u) => 12 * (1 - t) + 6 + (2.5 - 12 * (1 - t) - 6) * u),
    );
    along(twig.points, 0.15, 10, 36);
  }
  along(main.points, 0.3, 16, 40);
  return { limbs, spots, ridges };
}

const shapes = geometry();

const palettes: Record<Season, { wood: string; tones: [string, string, string]; vein: string }> = {
  spring: { wood: '#6d4b3d', tones: ['#ffb8d2', '#ffd4e3', '#f68db5'], vein: '#e0679a' },
  summer: { wood: '#5f4334', tones: ['#57b85a', '#86d06a', '#2f8f4e'], vein: '#246b3a' },
  autumn: { wood: '#5f4334', tones: ['#f3922c', '#f7c04a', '#d6532a'], vein: '#a8401d' },
  winter: { wood: '#8796b3', tones: ['#ffffff', '#e8f2ff', '#cfe0f7'], vein: '#a9bfdf' },
};

function Leaf({ size, fill, vein }: { size: number; fill: string; vein: string }) {
  const l = size;
  const w = size * 0.42;
  return (
    <>
      <path
        d={`M0 0 C ${n(l * 0.3)} ${n(-w)} ${n(l * 0.75)} ${n(-w)} ${n(l)} 0 C ${n(l * 0.75)} ${n(w)} ${n(l * 0.3)} ${n(w)} 0 0 Z`}
        fill={fill}
      />
      <path
        d={`M${n(l * 0.08)} 0 L${n(l * 0.9)} 0`}
        stroke={vein}
        strokeWidth={1.2}
        opacity={0.55}
      />
      <path
        d={`M${n(l * 0.2)} ${n(-w * 0.35)} C ${n(l * 0.4)} ${n(-w * 0.7)} ${n(l * 0.6)} ${n(-w * 0.7)} ${n(l * 0.78)} ${n(-w * 0.3)}`}
        stroke="#fff"
        strokeWidth={1.6}
        fill="none"
        opacity={0.5}
        strokeLinecap="round"
      />
    </>
  );
}

function Blossom({ size, fill, centre }: { size: number; fill: string; centre: string }) {
  const r = size * 0.32;
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <circle
            key={i}
            cx={n(Math.cos(a) * r * 0.95)}
            cy={n(Math.sin(a) * r * 0.95)}
            r={n(r * 0.72)}
            fill={fill}
            stroke="#fff"
            strokeOpacity={0.6}
            strokeWidth={1}
          />
        );
      })}
      <circle r={n(r * 0.38)} fill={centre} />
      <circle cx={n(-r * 0.3)} cy={n(-r * 0.5)} r={n(r * 0.22)} fill="#fff" opacity={0.7} />
    </>
  );
}

export function SeasonBranch({ season, className }: { season: Season; className?: string }) {
  const palette = palettes[season];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      aria-hidden
      focusable="false"
      data-season={season}
    >
      <defs>
        <linearGradient id={`wood-${season}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={palette.wood} />
          <stop offset="1" stopColor={season === 'winter' ? '#b6c3da' : '#8a6450'} />
        </linearGradient>
        <filter id={`soft-${season}`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1a2350" floodOpacity="0.18" />
        </filter>
      </defs>
      <g className="weather-branch-sway" filter={`url(#soft-${season})`}>
        {shapes.limbs.map((d, i) => (
          <path key={i} d={d} fill={`url(#wood-${season})`} />
        ))}
        {season === 'winter'
          ? shapes.ridges.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="none"
                stroke="#fff"
                strokeWidth={i === 0 ? 9 : 5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.95}
              />
            ))
          : null}
        {shapes.spots.map(({ at, angle, size, tone }, i) => (
          <g
            key={i}
            transform={`translate(${at[0].toFixed(1)} ${at[1].toFixed(1)}) rotate(${((angle * 180) / Math.PI).toFixed(1)})`}
          >
            {season === 'spring' ? (
              i % 4 === 3 ? (
                <Leaf size={size * 0.8} fill="#8fd36b" vein="#4c9a3c" />
              ) : (
                <g transform={`translate(${n(size * 0.55)} 0)`}>
                  <Blossom size={size * 1.25} fill={palette.tones[tone]!} centre="#f5a524" />
                </g>
              )
            ) : season === 'winter' ? (
              i % 3 === 0 ? (
                <g transform={`translate(${n(size * 0.3)} 0)`}>
                  {[0, 60, 120].map((r) => (
                    <path
                      key={r}
                      d={`M${n(-size * 0.22)} 0 L${n(size * 0.22)} 0`}
                      transform={`rotate(${r})`}
                      stroke="#fff"
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              ) : null
            ) : (
              <Leaf size={size} fill={palette.tones[tone]!} vein={palette.vein} />
            )}
          </g>
        ))}
      </g>
    </svg>
  );
}
