'use client';

import { Gloss, GroundShadow, Linear, lv, Radial, useGradientIds } from '../paint';
import { Flame, Steam, Twinkle } from '../parts';

/**
 * Live food and drink: a fika cup with a cinnamon bun, a candlelit dinner
 * with glasses that touch, and a grill with dancing flames.
 */

export function Coffee() {
  const { ids, url } = useGradientIds(['saucer', 'cup', 'coffee', 'bun', 'swirl'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.saucer}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D6DEEA'],
          ]}
        />
        <Linear
          id={ids.cup}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#9FE6CF'],
            [0.55, '#45C4A0'],
            [1, '#23977A'],
          ]}
        />
        <Radial
          id={ids.coffee}
          cx={0.45}
          cy={0.4}
          r={0.7}
          stops={[
            [0, '#A9714A'],
            [1, '#5A3520'],
          ]}
        />
        <Radial
          id={ids.bun}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#FFD89A'],
            [0.6, '#E9A24E'],
            [1, '#C27A2E'],
          ]}
        />
        <Linear
          id={ids.swirl}
          stops={[
            [0, '#B9692B'],
            [1, '#8A4A1C'],
          ]}
        />
      </defs>
      <GroundShadow cx={60} cy={100} rx={48} ry={7} />
      <ellipse cx={50} cy={90} rx={36} ry={9} fill={url.saucer} />
      <ellipse cx={50} cy={88} rx={24} ry={5} fill="#E6ECF4" />
      <path
        d="M72 62 q14 0 14 10 q0 10 -14 10"
        stroke="#2FA587"
        strokeWidth={5.5}
        strokeLinecap="round"
        fill="none"
      />
      <path d="M26 56 H74 V68 Q74 90 50 90 Q26 90 26 68Z" fill={url.cup} />
      <ellipse cx={50} cy={56} rx={24} ry={6} fill="#D9F7EE" />
      <ellipse cx={50} cy={57} rx={20} ry={4.4} fill={url.coffee} />
      <path
        d="M50 59.5 C46 56.5 46.5 54 49 54.6 L50 55.4 L51 54.6 C53.5 54 54 56.5 50 59.5Z"
        fill="#F1D6B4"
      />
      <Gloss d="M30 62 Q30 78 40 86 Q32 82 30 72Z" opacity={0.5} />
      <Steam xs={[42, 52, 62]} y={46} height={16} />
      <g className="la la-bob" style={lv({ d: '3.4s', amp: '-1.5px' })}>
        <ellipse cx={94} cy={90} rx={17} ry={4} fill="#1A2350" opacity={0.12} />
        <ellipse cx={94} cy={82} rx={17} ry={11} fill={url.bun} />
        <path
          d="M94 82 m-2 0 a3 2.4 0 1 1 5 0.6 a6.5 4.6 0 1 1 -11 -1.6 a10 7 0 1 1 18 2.6"
          stroke={url.swirl}
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
        {[
          [86, 77],
          [97, 75],
          [103, 81],
          [90, 87],
          [100, 87],
        ].map(([x, y]) => (
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={2.4}
            height={2}
            rx={0.6}
            fill="#FFFFFF"
            opacity={0.95}
          />
        ))}
        <Gloss d="M82 76 Q88 72 96 72 Q88 74 84 80Z" opacity={0.45} />
      </g>
      <Twinkle x={104} y={62} r={4.5} fill="#FFFFFF" delay={-0.6} />
    </>
  );
}

export function Dinner() {
  const { ids, url } = useGradientIds(['candle', 'glow', 'glass', 'wine'] as const);
  const glass = (x: number, amp: string, delay: string) => (
    <g className="la la-rock" style={lv({ d: '3.2s', amp, delay, o: '50% 100%' })}>
      <ellipse cx={x} cy={93} rx={9} ry={2.6} fill="#E8EEF7" />
      <rect x={x - 1.2} y={68} width={2.4} height={25} rx={1.2} fill="#E8EEF7" />
      <path
        d={`M${x - 11} 40 H${x + 11} Q${x + 13} 62 ${x} 68 Q${x - 13} 62 ${x - 11} 40Z`}
        fill={url.glass}
      />
      <path
        d={`M${x - 10} 52 H${x + 10} Q${x + 10.5} 63 ${x} 66 Q${x - 10.5} 63 ${x - 10} 52Z`}
        fill={url.wine}
      />
      <path
        d={`M${x - 11} 40 H${x + 11} Q${x + 13} 62 ${x} 68 Q${x - 13} 62 ${x - 11} 40Z`}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={1.6}
        opacity={0.9}
      />
      <Gloss d={`M${x - 8} 44 Q${x - 8} 58 ${x - 3} 63 Q${x - 6} 56 ${x - 6} 44Z`} opacity={0.7} />
    </g>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.candle}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#FFFDF4'],
            [1, '#EBD9AE'],
          ]}
        />
        <Radial
          id={ids.glow}
          stops={[
            [0, '#FFE08A', 0.85],
            [1, '#FFB020', 0],
          ]}
        />
        <Linear
          id={ids.glass}
          stops={[
            [0, '#FFFFFF', 0.55],
            [1, '#DDE8F6', 0.4],
          ]}
        />
        <Linear
          id={ids.wine}
          stops={[
            [0, '#F05A8C'],
            [1, '#A3144A'],
          ]}
        />
      </defs>
      <GroundShadow cx={60} cy={100} rx={50} ry={6} />
      <circle
        className="la la-pulse"
        style={lv({ d: '1.8s', s: 1.18 })}
        cx={28}
        cy={42}
        r={20}
        fill={url.glow}
      />
      <rect x={21} y={50} width={14} height={46} rx={4} fill={url.candle} />
      <path d="M21 56 Q24 62 26 56 Q28 66 31 56 Q33 60 35 56 V54 H21Z" fill="#FFFDF4" />
      <ellipse cx={28} cy={96} rx={13} ry={3.5} fill="#F5B700" />
      <rect x={27.2} y={44} width={1.6} height={7} rx={0.8} fill="#3B2A1A" />
      <Flame x={28} y={47} size={0.55} />
      {glass(68, '-5deg', '0s')}
      {glass(98, '5deg', '0s')}
      <Twinkle x={83} y={34} r={6} fill="#FFE27A" duration={3.2} delay={-2.4} />
    </>
  );
}

export function Grill() {
  const { ids, url } = useGradientIds(['bowl', 'sausage', 'pepper', 'corn'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.bowl}
          stops={[
            [0, '#FF7A6B'],
            [0.6, '#E2453A'],
            [1, '#B32F26'],
          ]}
        />
        <Linear
          id={ids.sausage}
          stops={[
            [0, '#E0785A'],
            [1, '#A8452C'],
          ]}
        />
        <Linear
          id={ids.pepper}
          stops={[
            [0, '#8BE07A'],
            [1, '#2E9E4F'],
          ]}
        />
        <Linear
          id={ids.corn}
          stops={[
            [0, '#FFE680'],
            [1, '#F5B800'],
          ]}
        />
      </defs>
      <GroundShadow cy={108} rx={40} ry={5} />
      <path
        d="M42 86 L32 108 M78 86 L88 108 M60 92 V108"
        stroke="#374151"
        strokeWidth={4}
        strokeLinecap="round"
      />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          className="la la-rise"
          style={lv({ d: '3.2s', delay: `${-i * 1.05}s`, amp: '-26px', s: 1.8 })}
          cx={44 + i * 16}
          cy={40}
          r={5}
          fill="#E5E9F0"
          opacity={0.85}
        />
      ))}
      <Flame x={42} y={64} size={0.7} delay={0} />
      <Flame x={60} y={64} size={0.85} delay={-0.35} />
      <Flame x={78} y={64} size={0.7} delay={-0.6} />
      <path d="M26 62 H94 Q94 94 60 94 Q26 94 26 62Z" fill={url.bowl} />
      <Gloss d="M32 66 Q34 82 46 89 Q36 86 32 74Z" opacity={0.4} />
      <rect x={22} y={59} width={76} height={4} rx={2} fill="#4B5563" />
      <path
        d="M30 61 V59 M40 61 V59 M50 61 V59 M60 61 V59 M70 61 V59 M80 61 V59 M90 61 V59"
        stroke="#9CA3AF"
        strokeWidth={1.4}
      />
      <g className="la la-bob" style={lv({ d: '1.4s', amp: '-1px' })}>
        <rect x={28} y={50} width={26} height={9} rx={4.5} fill={url.sausage} />
        <path d="M33 52 L37 57 M40 52 L44 57 M47 52 L51 57" stroke="#7A2E1C" strokeWidth={1.4} />
        <rect x={56} y={48} width={10} height={11} rx={4} fill={url.pepper} />
        <rect x={68} y={49} width={24} height={10} rx={5} fill={url.corn} />
        <path d="M72 50 V58 M77 50 V58 M82 50 V58 M87 50 V58" stroke="#E0A000" strokeWidth={1.2} />
        <Gloss d="M31 51 H50 Q40 53 31 55Z" opacity={0.5} />
      </g>
    </>
  );
}
