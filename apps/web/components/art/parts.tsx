import { lv, useGradientIds } from './paint';

/**
 * Moving parts shared by the live illustrations (styles/live-art.css): steam,
 * wheels, water, birds, flames and twinkling stars. Each one is complete when
 * still; the motion only starts when the art is live.
 */
/** Wisps of steam over a hot dish or a cup. Still: three soft curls. */
export function Steam({ xs, y, height = 14 }: { xs: number[]; y: number; height?: number }) {
  return (
    <g fill="none" strokeLinecap="round">
      {xs.map((x, i) => {
        const d = `M${x} ${y} q-4 ${-height / 4} 0 ${-height / 2} q4 ${-height / 4} 0 ${-height / 2}`;
        return (
          <g
            key={x}
            className="la la-rise"
            style={lv({ d: '2.8s', delay: `${-i * 0.9}s`, amp: '-12px', o: '50% 100%' })}
          >
            <path d={d} stroke="#8A4B1C" strokeOpacity={0.16} strokeWidth={5.4} />
            <path d={d} stroke="#FFFFFF" strokeWidth={3} strokeOpacity={0.95} />
          </g>
        );
      })}
    </g>
  );
}

/**
 * Softens a scene's square edges into the round bubble: whatever is inside
 * fades out towards the rim, so water and sand never end in a hard line.
 */
export function RoundFade({ children }: { children: React.ReactNode }) {
  const { ids, url } = useGradientIds(['fade', 'mask'] as const);
  return (
    <>
      <defs>
        <radialGradient id={ids.fade} gradientUnits="userSpaceOnUse" cx={60} cy={60} r={62}>
          <stop offset={0} stopColor="#FFFFFF" />
          <stop offset={0.72} stopColor="#FFFFFF" />
          <stop offset={1} stopColor="#000000" />
        </radialGradient>
        <mask id={ids.mask} maskUnits="userSpaceOnUse" x={0} y={0} width={120} height={120}>
          <rect width={120} height={120} fill={url.fade} />
        </mask>
      </defs>
      <g mask={`url(#${ids.mask})`}>{children}</g>
    </>
  );
}

/** Short lines streaming back from something moving fast. */
export function SpeedLines({ x, ys }: { x: number; ys: number[] }) {
  return (
    <g stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" opacity={0.9}>
      {ys.map((y, i) => (
        <path
          key={y}
          className="la la-cross"
          style={lv({ d: '1.1s', delay: `${-i * 0.37}s`, x0: '8px', x1: '-10px' })}
          d={`M${x} ${y} h${10 - (i % 2) * 4}`}
        />
      ))}
    </g>
  );
}

/**
 * Water that moves: a band of waves one period (32) wider than the scene on
 * each side, drifting by one period, so the loop never shows a seam.
 */
export function MovingWater({
  fill,
  y = 92,
  crestY = 100,
}: {
  fill: string;
  y?: number;
  crestY?: number;
}) {
  return (
    <RoundFade>
      <g className="la la-drift" style={lv({ d: '3.2s', amp: '-32px' })}>
        <path
          d={`M-32 ${y} Q-16 ${y - 6} 0 ${y} T32 ${y} T64 ${y} T96 ${y} T128 ${y} T160 ${y} V120 H-32Z`}
          fill={fill}
        />
      </g>
      <g className="la la-drift" style={lv({ d: '4.4s', amp: '-32px' })}>
        <path
          d={`M-18 ${crestY} q6 -4 12 0 M14 ${crestY + 2} q6 -4 12 0 M46 ${crestY} q6 -4 12 0 M78 ${crestY + 2} q6 -4 12 0 M110 ${crestY} q6 -4 12 0 M142 ${crestY + 2} q6 -4 12 0`}
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </RoundFade>
  );
}

/** A wheel with a hub and spokes, so its turning shows. */
export function Wheel({ cx, cy, r = 11 }: { cx: number; cy: number; r?: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#1F2937" />
      <g className="la la-spin" style={lv({ d: '0.7s' })}>
        <circle cx={cx} cy={cy} r={r * 0.46} fill="#CBD5E1" />
        <path
          d={`M${cx - r * 0.42} ${cy} H${cx + r * 0.42} M${cx} ${cy - r * 0.42} V${cy + r * 0.42}`}
          stroke="#64748B"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </g>
      <circle cx={cx - r * 0.14} cy={cy - r * 0.14} r={r * 0.14} fill="#FFFFFF" opacity={0.8} />
    </g>
  );
}

/** A small gull: two arcs, flapping as it crosses the sky. */
export function Bird({
  x,
  y,
  scale = 1,
  color = '#334155',
  motion,
}: {
  x: number;
  y: number;
  scale?: number;
  color?: string;
  motion?: React.CSSProperties;
}) {
  return (
    <g className="la la-cross" style={motion}>
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <path
          className="la la-flap"
          style={lv({ d: '0.55s', o: '50% 100%' })}
          d="M-8 0 Q-4 -5 0 0 Q4 -5 8 0"
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
    </g>
  );
}

/** A flame in three layers that flicker out of step. `x`, `y`: the base. */
export function Flame({
  x,
  y,
  size = 1,
  delay = 0,
}: {
  x: number;
  y: number;
  size?: number;
  delay?: number;
}) {
  const shape = (h: number, w: number) =>
    `M0 0 C${-w} 0 ${-w * 1.1} ${-h * 0.45} ${-w * 0.35} ${-h * 0.7} C${-w * 0.2} ${-h * 0.55} ${w * 0.05} ${-h * 0.75} 0 ${-h} C${w * 0.6} ${-h * 0.7} ${w * 1.1} ${-h * 0.4} ${w} ${-h * 0.15} C${w * 0.9} ${-h * 0.05} ${w * 0.6} 0 0 0Z`;
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path
        className="la la-flicker"
        style={lv({ d: '1s', delay: `${delay}s`, o: '50% 100%' })}
        d={shape(30, 12)}
        fill="#FF7A1A"
      />
      <path
        className="la la-flicker"
        style={lv({ d: '0.8s', delay: `${delay - 0.3}s`, o: '50% 100%' })}
        d={shape(22, 8.5)}
        fill="#FFB020"
      />
      <path
        className="la la-flicker"
        style={lv({ d: '0.7s', delay: `${delay - 0.5}s`, o: '50% 100%' })}
        d={shape(13, 5)}
        fill="#FFF3B0"
      />
    </g>
  );
}

/** A four-pointed sparkle that twinkles. */
export function Twinkle({
  x,
  y,
  r = 5,
  fill = '#FFFFFF',
  delay = 0,
  duration = 2.4,
}: {
  x: number;
  y: number;
  r?: number;
  fill?: string;
  delay?: number;
  duration?: number;
}) {
  const k = r * 0.28;
  return (
    <path
      className="la la-twinkle"
      style={lv({ d: `${duration}s`, delay: `${delay}s` })}
      d={`M${x} ${y - r} L${x + k} ${y - k} L${x + r} ${y} L${x + k} ${y + k} L${x} ${y + r} L${x - k} ${y + k} L${x - r} ${y} L${x - k} ${y - k}Z`}
      fill={fill}
    />
  );
}
