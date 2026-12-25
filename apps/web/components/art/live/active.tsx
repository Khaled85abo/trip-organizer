'use client';

import { Gloss, GroundShadow, Linear, lv, polar, Radial, useGradientIds } from '../paint';
import { MovingWater, Twinkle } from '../parts';

/**
 * Live sport and play: bowling pins that wobble as the ball rolls in, skis
 * in the snow under falling flakes, a golf flag in the wind, a float that
 * bobs while a fish jumps, and a ball that bounces. And the planner's plus,
 * which breathes while it waits for the next step.
 */

export function Bowling() {
  const { ids, url } = useGradientIds(['ball', 'pin'] as const);
  const pin = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path
        d="M0 -36 C6 -36 7 -28 5 -22 C4 -18 10 -10 10 2 C10 12 6 16 4 18 H-4 C-6 16 -10 12 -10 2 C-10 -10 -4 -18 -5 -22 C-7 -28 -6 -36 0 -36Z"
        fill={url.pin}
      />
      <path d="M-5.6 -22 H5.6 M-6.6 -18 H6.6" stroke="#E0453A" strokeWidth={2.4} />
      <Gloss d="M-4 -32 Q-5 -26 -3 -23 Q-1 -28 -2 -33Z" opacity={0.8} />
    </g>
  );
  return (
    <>
      <defs>
        <Radial
          id={ids.ball}
          cx={0.35}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#9B8CFF'],
            [0.55, '#5B45D6'],
            [1, '#2E1F8F'],
          ]}
        />
        <Linear
          id={ids.pin}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE3EE'],
          ]}
        />
      </defs>
      <GroundShadow cx={70} cy={98} rx={38} ry={5} />
      <g
        className="la la-rock"
        style={lv({ d: '1.6s', amp: '4deg', o: '50% 100%', delay: '-0.4s' })}
      >
        {pin(74, 74, 0.82)}
      </g>
      <g className="la la-rock" style={lv({ d: '1.6s', amp: '5deg', o: '50% 100%' })}>
        {pin(96, 76, 0.86)}
      </g>
      <g
        className="la la-rock"
        style={lv({ d: '1.6s', amp: '3deg', o: '50% 100%', delay: '-0.8s' })}
      >
        {pin(84, 82, 0.95)}
      </g>
      <g className="la la-spin" style={lv({ d: '2.4s' })}>
        <circle cx={36} cy={80} r={20} fill={url.ball} />
        <circle cx={31} cy={72} r={3} fill="#1B1260" />
        <circle cx={40} cy={71} r={3} fill="#1B1260" />
        <circle cx={36} cy={79} r={3.4} fill="#1B1260" />
      </g>
      <Gloss d="M24 70 Q28 62 38 61 Q30 66 27 74Z" opacity={0.6} />
      <Twinkle x={20} y={50} r={4} delay={-0.6} />
    </>
  );
}

export function Ski() {
  const { ids, url } = useGradientIds(['snow', 'skiA', 'skiB'] as const);
  const flakes: [number, number, number][] = [
    [22, 22, 0],
    [48, 14, -1.1],
    [96, 18, -0.5],
    [104, 44, -1.8],
    [16, 50, -2.4],
  ];
  return (
    <>
      <defs>
        <Linear
          id={ids.snow}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D6E6FA'],
          ]}
        />
        <Linear
          id={ids.skiA}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#FF8A7A'],
            [1, '#E0453A'],
          ]}
        />
        <Linear
          id={ids.skiB}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#7FB3FF'],
            [1, '#3B6FD6'],
          ]}
        />
      </defs>
      {flakes.map(([x, y, delay]) => (
        <circle
          key={`${x}-${y}`}
          className="la la-fall"
          style={lv({ d: '3.2s', delay: `${delay}s`, amp: '34px' })}
          cx={x}
          cy={y}
          r={2.2}
          fill="#FFFFFF"
        />
      ))}
      <g transform="rotate(-14 52 66)">
        <rect x={47} y={18} width={9} height={74} rx={4.5} fill={url.skiA} />
        <path d="M47 24 Q51.5 12 56 24Z" fill={url.skiA} />
        <rect x={46} y={58} width={11} height={7} rx={2} fill="#1F2937" />
        <Gloss d="M49 26 H51 V86 H49Z" opacity={0.5} />
      </g>
      <g transform="rotate(14 68 66)">
        <rect x={64} y={18} width={9} height={74} rx={4.5} fill={url.skiB} />
        <path d="M64 24 Q68.5 12 73 24Z" fill={url.skiB} />
        <rect x={63} y={58} width={11} height={7} rx={2} fill="#1F2937" />
        <Gloss d="M66 26 H68 V86 H66Z" opacity={0.5} />
      </g>
      <path
        d="M30 32 L36 92 M90 32 L84 92"
        stroke="#64748B"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
      <circle cx={30} cy={32} r={3} fill="#334155" />
      <circle cx={90} cy={32} r={3} fill="#334155" />
      <ellipse cx={35} cy={84} rx={5} ry={1.6} fill="#94A3B8" />
      <ellipse cx={85} cy={84} rx={5} ry={1.6} fill="#94A3B8" />
      <path d="M-4 112 Q20 82 60 84 Q100 86 124 104 V124 H-4Z" fill={url.snow} />
      <path
        d="M18 92 Q40 84 60 86"
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
      />
    </>
  );
}

export function Golf() {
  const { ids, url } = useGradientIds(['green', 'ball', 'flag'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.green}
          stops={[
            [0, '#8BE08A'],
            [1, '#3FA65A'],
          ]}
        />
        <Radial
          id={ids.ball}
          cx={0.35}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#FFFFFF'],
            [0.7, '#F1F5F9'],
            [1, '#CBD5E1'],
          ]}
        />
        <Linear
          id={ids.flag}
          stops={[
            [0, '#FF8A7A'],
            [1, '#E0453A'],
          ]}
        />
      </defs>
      <ellipse cx={60} cy={92} rx={52} ry={16} fill={url.green} />
      <ellipse cx={60} cy={88} rx={44} ry={11} fill="#9BE69A" opacity={0.6} />
      <ellipse cx={74} cy={90} rx={7} ry={2.6} fill="#1F5A2E" />
      <path d="M74 90 V24" stroke="#F8FAFC" strokeWidth={2.6} strokeLinecap="round" />
      <g className="la la-wave" style={lv({ d: '1.6s', o: '0% 50%' })}>
        <path d="M75 24 L100 31 L75 39Z" fill={url.flag} />
      </g>
      <path d="M40 98 L42 88 H46 L48 98Z" fill="#FFFFFF" opacity={0.9} />
      <g className="la la-bob" style={lv({ d: '2.6s', amp: '-1.5px' })}>
        <circle cx={44} cy={81} r={8} fill={url.ball} />
        {[
          [41, 78],
          [46, 77],
          [44, 82],
          [48, 82],
          [40, 83],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={0.9} fill="#94A3B8" />
        ))}
      </g>
      <Twinkle x={30} y={40} r={4} delay={-1} />
      <Twinkle x={104} y={56} r={3} delay={-0.3} />
    </>
  );
}

export function Fishing() {
  const { ids, url } = useGradientIds(['water', 'fish', 'float'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.water}
          stops={[
            [0, '#7CC4F5'],
            [1, '#3B8BD9'],
          ]}
        />
        <Linear
          id={ids.fish}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFD08A'],
            [1, '#F08A3C'],
          ]}
        />
        <Radial
          id={ids.float}
          cx={0.35}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#FF9A8A'],
            [1, '#D63A2E'],
          ]}
        />
      </defs>
      <path
        d="M8 100 Q36 40 92 18"
        stroke="#8B5A2B"
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={22} cy={78} r={4.5} fill="#475569" />
      <path d="M92 18 L96 70" stroke="#334155" strokeWidth={1} opacity={0.75} />
      <g className="la la-hop" style={lv({ d: '2.8s', amp: '-30px', delay: '-0.8s' })}>
        <g transform="rotate(-24 40 88)">
          <path d="M28 88 Q40 78 52 88 Q40 98 28 88Z" fill={url.fish} />
          <path d="M28 88 L20 82 L21 94Z" fill={url.fish} />
          <circle cx={47} cy={86} r={1.6} fill="#1F2937" />
          <Gloss d="M34 84 Q40 81 46 83 Q40 84 35 86Z" opacity={0.6} />
        </g>
      </g>
      <MovingWater fill={url.water} y={78} crestY={88} />
      <g className="la la-bob" style={lv({ d: '1.8s', amp: '-2.5px' })}>
        <circle cx={96} cy={74} r={5.5} fill={url.float} />
        <path d="M90.5 74 H101.5" stroke="#FFFFFF" strokeWidth={2.2} />
        <path d="M96 68.5 V64" stroke="#334155" strokeWidth={1.4} />
      </g>
      <circle
        className="la la-ripple"
        style={lv({ d: '2.4s', s: '1.8' })}
        cx={96}
        cy={80}
        r={8}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={1.6}
      />
    </>
  );
}

export function Sports() {
  const { ids, url } = useGradientIds(['ball'] as const);
  const patch = (cx: number, cy: number, r: number) => {
    const points = [0, 1, 2, 3, 4].map((i) =>
      polar(cx, cy, r, (i * 2 * Math.PI) / 5 - Math.PI / 2),
    );
    return `M${points.map(([x, y]) => `${x} ${y}`).join(' L')}Z`;
  };
  return (
    <>
      <defs>
        <Radial
          id={ids.ball}
          cx={0.35}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#FFFFFF'],
            [0.75, '#F1F5F9'],
            [1, '#C5CFDD'],
          ]}
        />
      </defs>
      <path
        d="M14 92 V40 H106 V92"
        stroke="#FFFFFF"
        strokeWidth={4}
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M20 44 V90 M32 44 V90 M44 44 V90 M56 44 V90 M68 44 V90 M80 44 V90 M92 44 V90 M18 52 H102 M18 64 H102 M18 76 H102"
        stroke="#FFFFFF"
        strokeWidth={1}
        opacity={0.55}
      />
      <ellipse cx={60} cy={100} rx={22} ry={4.5} fill="#1A2350" opacity={0.14} />
      <g className="la la-hop" style={lv({ d: '1.8s', amp: '-14px' })}>
        <circle cx={60} cy={78} r={20} fill={url.ball} />
        <path d={patch(60, 78, 7)} fill="#1F2937" />
        {[0, 1, 2, 3, 4].map((i) => {
          const [x, y] = polar(60, 78, 17, (i * 2 * Math.PI) / 5 - Math.PI / 2 + Math.PI / 5);
          return <path key={i} d={patch(x, y, 4.6)} fill="#1F2937" />;
        })}
        <circle cx={60} cy={78} r={20} fill="none" stroke="#CBD5E1" strokeWidth={1} />
        <Gloss d="M47 68 Q52 60 62 59 Q54 63 50 71Z" opacity={0.75} />
      </g>
      <Twinkle x={100} y={26} r={4.5} delay={-0.7} />
      <Twinkle x={22} y={24} r={3.5} delay={-1.5} />
    </>
  );
}

/** The planner's plus: a glossy cushion of a plus that breathes, with sparkles around it. */
export function PlusArt() {
  const { ids, url } = useGradientIds(['body', 'edge'] as const);
  const shape =
    'M48 18 H72 Q78 18 78 24 V42 H96 Q102 42 102 48 V72 Q102 78 96 78 H78 V96 Q78 102 72 102 H48 Q42 102 42 96 V78 H24 Q18 78 18 72 V48 Q18 42 24 42 H42 V24 Q42 18 48 18Z';
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFC27A'],
            [0.55, '#FF8A3D'],
            [1, '#EF6420'],
          ]}
        />
        <Linear
          id={ids.edge}
          stops={[
            [0, '#D9531A'],
            [1, '#B8410F'],
          ]}
        />
      </defs>
      <GroundShadow cy={108} rx={30} ry={4.5} />
      <g className="la la-pulse" style={lv({ d: '2.6s', s: '1.06' })}>
        <g transform="translate(0 4)">
          <path d={shape} fill={url.edge} />
        </g>
        <path d={shape} fill={url.body} />
        <Gloss d="M47 22 H71 Q74 22 74 25 V30 Q60 26 46 30 V25 Q46 22 47 22Z" opacity={0.6} />
        <Gloss d="M23 46 H40 V52 Q30 49 22 53 V48 Q22 46 23 46Z" opacity={0.5} />
      </g>
      <Twinkle x={100} y={20} r={6} delay={-0.4} />
      <Twinkle x={18} y={98} r={4.5} delay={-1.3} />
      <Twinkle x={104} y={100} r={3.5} delay={-2} />
    </>
  );
}
