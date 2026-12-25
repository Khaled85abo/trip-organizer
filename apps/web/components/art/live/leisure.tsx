'use client';

import { Gloss, GroundShadow, Linear, lv, polar, Radial, useGradientIds } from '../paint';
import { Twinkle } from '../parts';

/**
 * Live food, culture and fun: a picnic with a butterfly, wine with grapes,
 * a cocktail with rising bubbles, theatre masks that nod, popcorn that pops
 * beside a turning film reel, and a castle with its flags in the wind.
 */

export function Picnic() {
  const { ids, url } = useGradientIds(['basket', 'lid', 'apple'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.basket}
          stops={[
            [0, '#F8D99A'],
            [1, '#C98B3A'],
          ]}
        />
        <Linear
          id={ids.lid}
          stops={[
            [0, '#FCE6B8'],
            [1, '#E0AD5E'],
          ]}
        />
        <Radial
          id={ids.apple}
          cx={0.35}
          cy={0.3}
          r={0.75}
          stops={[
            [0, '#FF8A7A'],
            [0.6, '#F0453A'],
            [1, '#C42A22'],
          ]}
        />
      </defs>
      <path d="M8 96 L30 74 H112 L94 104 H14Z" fill="#FFFFFF" />
      <path
        d="M19 85 H104 M30 74 L14 104 M51 74 L38 104 M72 74 L62 104 M93 74 L86 104"
        stroke="#F26D7D"
        strokeWidth={5}
        opacity={0.75}
      />
      <GroundShadow cx={56} cy={88} rx={28} ry={4} />
      <path
        d="M38 52 Q56 26 74 52"
        stroke="#B97E2A"
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <path d="M32 54 H80 L75 86 Q74 89 70 89 H42 Q38 89 37 86Z" fill={url.basket} />
      <path
        d="M34 62 H78 M35 70 H77 M36 78 H76 M46 54 V89 M56 54 V89 M66 54 V89"
        stroke="#A8702A"
        strokeWidth={1.2}
        opacity={0.55}
      />
      <rect x={30} y={50} width={52} height={7} rx={3.5} fill={url.lid} />
      <Gloss d="M34 51 H78 Q80 51 80 53 H32 Q32 51 34 51Z" opacity={0.6} />
      <circle cx={92} cy={80} r={9} fill={url.apple} />
      <path
        d="M92 71 q1 -4 4 -5"
        stroke="#6B4423"
        strokeWidth={1.8}
        fill="none"
        strokeLinecap="round"
      />
      <path d="M93 70 q6 -4 9 0 q-5 3 -9 0Z" fill="#4CB85F" />
      <circle cx={89} cy={77} r={2.2} fill="#FFFFFF" opacity={0.7} />
      <g
        className="la la-cross"
        style={lv({ d: '5.5s', x0: '-24px', y0: '8px', x1: '28px', y1: '-10px' })}
      >
        <g transform="translate(60 26)">
          <path
            className="la la-flap"
            style={lv({ d: '0.35s', s: '0.3', o: '50% 50%' })}
            d="M0 0 C-8 -9 -13 -2 -7 3 C-11 8 -4 10 0 3 C4 10 11 8 7 3 C13 -2 8 -9 0 0Z"
            fill="#9B8CFF"
          />
          <path d="M0 -3 V5" stroke="#3F3D80" strokeWidth={1.6} strokeLinecap="round" />
        </g>
      </g>
    </>
  );
}

export function Wine() {
  const { ids, url } = useGradientIds(['bottle', 'glass', 'wine', 'grape'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.bottle}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#3E7A57'],
            [0.5, '#2A5A3F'],
            [1, '#1C3D2B'],
          ]}
        />
        <Linear
          id={ids.glass}
          stops={[
            [0, '#FFFFFF', 0.9],
            [1, '#E6EEF8', 0.75],
          ]}
        />
        <Linear
          id={ids.wine}
          stops={[
            [0, '#D94673'],
            [1, '#8E1B3F'],
          ]}
        />
        <Radial
          id={ids.grape}
          cx={0.35}
          cy={0.3}
          r={0.75}
          stops={[
            [0, '#C9B5FF'],
            [0.6, '#8A5CE6'],
            [1, '#5B35B0'],
          ]}
        />
      </defs>
      <GroundShadow cy={101} rx={44} ry={6} />
      <path
        d="M30 98 V58 Q30 48 37 42 V22 H47 V42 Q54 48 54 58 V98 Q54 101 50 101 H34 Q30 101 30 98Z"
        fill={url.bottle}
      />
      <rect x={36} y={18} width={12} height={8} rx={2} fill="#8E1B3F" />
      <rect x={30} y={64} width={24} height={20} rx={2} fill="#FFF6E6" />
      <path d="M35 71 H49 M37 76 H47" stroke="#C9A27A" strokeWidth={1.6} strokeLinecap="round" />
      <Gloss d="M33 56 Q34 48 39 45 Q36 52 36 60 V94 H33Z" opacity={0.35} />
      <g className="la la-rock" style={lv({ d: '3.6s', amp: '4deg', o: '50% 100%' })}>
        <ellipse cx={80} cy={99} rx={13} ry={3} fill={url.glass} />
        <rect x={78.5} y={74} width={3} height={25} rx={1.5} fill={url.glass} />
        <path d="M64 40 H96 Q98 66 80 76 Q62 66 64 40Z" fill={url.glass} />
        <path d="M65 54 H95 Q94 68 80 74 Q66 68 65 54Z" fill={url.wine} />
        <path
          d="M64 40 H96 Q98 66 80 76 Q62 66 64 40Z"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.6}
        />
        <Gloss d="M68 44 Q67 60 74 68 Q70 58 71 44Z" opacity={0.75} />
      </g>
      {[
        [96, 86],
        [104, 86],
        [100, 93],
        [108, 93],
        [104, 100],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={5} fill={url.grape} />
      ))}
      <path d="M100 80 q4 -6 10 -4 q-4 5 -10 4Z" fill="#4CB85F" />
      <Twinkle x={92} y={32} r={4.5} delay={-0.7} />
    </>
  );
}

export function Drinks() {
  const { ids, url } = useGradientIds(['glass', 'juice', 'lemon'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.glass}
          stops={[
            [0, '#FFFFFF', 0.85],
            [1, '#DCE7F5', 0.7],
          ]}
        />
        <Linear
          id={ids.juice}
          stops={[
            [0, '#FFD166'],
            [0.5, '#FF9A3C'],
            [1, '#F2557A'],
          ]}
        />
        <Radial
          id={ids.lemon}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFF7B8'],
            [0.7, '#FFE04A'],
            [1, '#F5B800'],
          ]}
        />
      </defs>
      <GroundShadow cy={103} rx={30} ry={5} />
      <g className="la la-rock" style={lv({ d: '3s', amp: '6deg', o: '0% 100%' })}>
        <path d="M70 42 L86 12" stroke="#FF6B8B" strokeWidth={4.5} strokeLinecap="round" />
        <path d="M84 16 L88 9" stroke="#FFFFFF" strokeWidth={4.5} strokeLinecap="round" />
      </g>
      <path d="M40 34 H80 L75 98 Q74 102 70 102 H50 Q46 102 45 98Z" fill={url.glass} />
      <path d="M42 48 H78 L74 96 Q73 99 70 99 H50 Q47 99 46 96Z" fill={url.juice} />
      {[
        [52, 90, 0],
        [62, 86, -0.8],
        [68, 92, -1.6],
        [57, 80, -2.2],
      ].map(([x, y, delay]) => (
        <circle
          key={`${x}-${y}`}
          className="la la-rise"
          style={lv({ d: '2.6s', delay: `${delay}s`, amp: '-34px' })}
          cx={x}
          cy={y}
          r={2}
          fill="#FFFFFF"
          opacity={0.85}
        />
      ))}
      <rect x={48} y={56} width={11} height={11} rx={2.5} fill="#FFFFFF" opacity={0.55} />
      <rect x={60} y={64} width={10} height={10} rx={2.5} fill="#FFFFFF" opacity={0.45} />
      <path
        d="M40 34 H80 L75 98 Q74 102 70 102 H50 Q46 102 45 98Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={1.6}
      />
      <Gloss d="M44 38 H50 L50 94 Q48 94 48 90Z" opacity={0.6} />
      <circle cx={40} cy={36} r={11} fill={url.lemon} />
      <circle cx={40} cy={36} r={8} fill="none" stroke="#FFFBE0" strokeWidth={1.4} />
      <path
        d="M40 28 V44 M32 36 H48 M34.5 30.5 L45.5 41.5 M45.5 30.5 L34.5 41.5"
        stroke="#FFFBE0"
        strokeWidth={1}
      />
      <g className="la la-rock" style={lv({ d: '2.4s', amp: '8deg', o: '50% 100%' })}>
        <path d="M78 34 L94 22" stroke="#7C5CDB" strokeWidth={1.6} />
        <path d="M80 22 Q93 8 106 22 Q93 17 80 22Z" fill="#7C5CDB" />
        <path d="M80 22 Q86 14 93 13 L93 19Z" fill="#B8A6FF" />
      </g>
      <Twinkle x={30} y={64} r={4} delay={-1} />
    </>
  );
}

export function Theatre() {
  const { ids, url } = useGradientIds(['gold', 'violet'] as const);
  const mask = (fill: string, smile: boolean) => (
    <>
      <path d="M-22 -24 Q0 -32 22 -24 Q24 6 0 22 Q-24 6 -22 -24Z" fill={fill} />
      <path d="M-14 -10 q5 -5 10 0 q-5 3 -10 0Z M4 -10 q5 -5 10 0 q-5 3 -10 0Z" fill="#3B2A5C" />
      <path
        d={smile ? 'M-10 4 Q0 14 10 4' : 'M-10 10 Q0 1 10 10'}
        stroke="#3B2A5C"
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d={smile ? 'M-16 -16 q4 -4 8 -2 M8 -18 q4 -2 8 2' : 'M-16 -19 q4 2 8 0 M8 -19 q4 -2 8 0'}
        stroke="#3B2A5C"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <Gloss d="M-18 -22 Q-4 -28 10 -25 Q-6 -24 -16 -12Z" opacity={0.5} />
    </>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.gold}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFE9A0'],
            [0.55, '#F6C343'],
            [1, '#D99A12'],
          ]}
        />
        <Linear
          id={ids.violet}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#D8CCFF'],
            [0.55, '#9F86F2'],
            [1, '#6E52CF'],
          ]}
        />
      </defs>
      <GroundShadow cy={102} rx={38} ry={5} />
      <g className="la la-rock" style={lv({ d: '3.4s', amp: '5deg', o: '50% 0%', delay: '-1.7s' })}>
        <g transform="translate(76 54) rotate(14)">{mask(url.violet, false)}</g>
      </g>
      <g className="la la-rock" style={lv({ d: '3.4s', amp: '5deg', o: '50% 0%' })}>
        <g transform="translate(46 58) rotate(-12)">{mask(url.gold, true)}</g>
      </g>
      <Twinkle x={98} y={28} r={4.5} delay={-0.5} />
      <Twinkle x={20} y={36} r={3.5} delay={-1.4} />
    </>
  );
}

export function Cinema() {
  const { ids, url } = useGradientIds(['reel', 'pop'] as const);
  const puffs: [number, number, number][] = [
    [44, 50, 7],
    [54, 45, 7.5],
    [65, 47, 7],
    [74, 52, 6.5],
    [49, 56, 6],
    [61, 54, 6.5],
    [70, 58, 6],
  ];
  return (
    <>
      <defs>
        <Linear
          id={ids.reel}
          stops={[
            [0, '#64748B'],
            [1, '#334155'],
          ]}
        />
        <Radial
          id={ids.pop}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFFFFF'],
            [0.7, '#FFF4D6'],
            [1, '#F5D48A'],
          ]}
        />
      </defs>
      <g className="la la-spin" style={lv({ d: '6s' })}>
        <circle cx={88} cy={40} r={22} fill={url.reel} />
        {[0, 1, 2, 3, 4].map((i) => {
          const [x, y] = polar(88, 40, 12, (i * 2 * Math.PI) / 5 - Math.PI / 2);
          return <circle key={i} cx={x} cy={y} r={5} fill="#CBD5E1" />;
        })}
        <circle cx={88} cy={40} r={3.5} fill="#CBD5E1" />
      </g>
      <GroundShadow cy={103} rx={34} ry={5} />
      {puffs.map(([x, y, r], i) => (
        <circle
          key={`${x}-${y}`}
          className={i < 4 ? 'la la-hop' : undefined}
          style={i < 4 ? lv({ d: '2.4s', delay: `${-i * 0.55}s`, amp: '-5px' }) : undefined}
          cx={x}
          cy={y}
          r={r}
          fill={url.pop}
        />
      ))}
      <path d="M36 58 H84 L77 100 Q76 103 72 103 H48 Q44 103 43 100Z" fill="#FFFFFF" />
      {[42, 58, 74].map((x) => (
        <path key={x} d={`M${x - 3} 58 H${x + 5} L${x + 2} 103 H${x - 3}Z`} fill="#F0453A" />
      ))}
      <path d="M35 56 H85 V62 H35Z" fill="#E2E8F0" />
      <Gloss d="M40 62 H46 L44 98 Q42 98 42 94Z" opacity={0.45} />
      <Twinkle x={28} y={40} r={4} delay={-0.9} />
    </>
  );
}

export function Castle() {
  const { ids, url } = useGradientIds(['stone', 'roof', 'door'] as const);
  const tower = (x: number, y: number, w: number) => (
    <>
      <rect x={x} y={y} width={w} height={96 - y} fill={url.stone} />
      <path
        d={`M${x - 3} ${y + 1} L${x + w / 2} ${y - 22} L${x + w + 3} ${y + 1}Z`}
        fill={url.roof}
      />
      <rect x={x + w / 2 - 3} y={y + 12} width={6} height={9} rx={3} fill="#5B4A9E" />
    </>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.stone}
          stops={[
            [0, '#FFF6EA'],
            [1, '#E6D3BE'],
          ]}
        />
        <Linear
          id={ids.roof}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8FB8FF'],
            [1, '#4A78E0'],
          ]}
        />
        <Linear
          id={ids.door}
          stops={[
            [0, '#B07A4A'],
            [1, '#7A4E2A'],
          ]}
        />
      </defs>
      <GroundShadow cy={99} rx={48} ry={5} />
      <g className="la la-wave" style={lv({ d: '1.8s', o: '0% 50%' })}>
        <path d="M60 12 L76 16 L60 20Z" fill="#F2557A" />
      </g>
      <path d="M60 30 V12" stroke="#475569" strokeWidth={1.6} />
      <rect x={30} y={52} width={60} height={44} fill={url.stone} />
      {[30, 42, 54, 66, 78].map((x) => (
        <rect key={x} x={x} y={46} width={7} height={7} fill={url.stone} />
      ))}
      {tower(48, 40, 24)}
      {tower(14, 56, 18)}
      {tower(88, 56, 18)}
      <path d="M50 96 V80 Q60 68 70 80 V96Z" fill={url.door} />
      <path d="M60 72 V96" stroke="#5E3A1E" strokeWidth={1.2} opacity={0.5} />
      <g className="la la-wave" style={lv({ d: '2.1s', o: '0% 50%', delay: '-0.6s' })}>
        <path d="M23 26 L34 29 L23 32Z" fill="#FFB020" />
      </g>
      <path d="M23 34 V26" stroke="#475569" strokeWidth={1.4} />
      <g className="la la-wave" style={lv({ d: '2s', o: '0% 50%', delay: '-1.1s' })}>
        <path d="M97 26 L108 29 L97 32Z" fill="#FFB020" />
      </g>
      <path d="M97 34 V26" stroke="#475569" strokeWidth={1.4} />
      <Gloss d="M50 42 H58 V94 H52Z" opacity={0.35} />
      <Twinkle x={104} y={70} r={3.5} delay={-0.4} />
    </>
  );
}
