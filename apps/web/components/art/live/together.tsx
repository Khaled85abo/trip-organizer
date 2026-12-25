'use client';

import { Gloss, GroundShadow, Linear, lv, polar, Radial, useGradientIds } from '../paint';
import { Twinkle } from '../parts';

/**
 * Live moments together: a welcome talk, a workshop where ideas light up,
 * a party with balloons and confetti, a night's sleep and a shopping stop.
 */

export function Megaphone() {
  const { ids, url } = useGradientIds(['cone', 'bell', 'handle'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.cone}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFC36B'],
            [0.6, '#FF8A2A'],
            [1, '#E0661A'],
          ]}
        />
        <Linear
          id={ids.bell}
          stops={[
            [0, '#FFFFFF'],
            [1, '#E3EAF4'],
          ]}
        />
        <Linear
          id={ids.handle}
          stops={[
            [0, '#4B5563'],
            [1, '#1F2937'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={36} ry={5} />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="la la-ripple"
          style={lv({ d: '2.1s', delay: `${-i * 0.7}s`, s: 1.35, o: '0% 50%' })}
          d={`M${88 + i * 7} ${38 - i * 6} Q${98 + i * 10} 56 ${88 + i * 7} ${74 + i * 6}`}
          stroke="#7A55E8"
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      ))}
      <g className="la la-rock" style={lv({ d: '2.6s', amp: '3deg', o: '20% 60%' })}>
        <rect
          x={34}
          y={64}
          width={10}
          height={26}
          rx={4}
          fill={url.handle}
          transform="rotate(-14 39 77)"
        />
        <path d="M18 48 L74 28 Q84 56 74 84 L18 66Z" fill={url.cone} />
        <rect x={10} y={46} width={12} height={22} rx={5} fill={url.handle} />
        <ellipse cx={75} cy={56} rx={9} ry={28} fill={url.bell} />
        <ellipse cx={76} cy={56} rx={5} ry={20} fill="#C9D3E3" />
        <Gloss d="M24 50 L70 33 Q72 36 72 38 L26 54Z" opacity={0.45} />
      </g>
    </>
  );
}

export function Workshop() {
  const { ids, url } = useGradientIds(['glass', 'glow', 'base', 'gear'] as const);
  const gear = (cx: number, cy: number, r: number, teeth: number) => (
    <>
      {Array.from({ length: teeth }, (_, i) => {
        const a = (i / teeth) * 360;
        return (
          <rect
            key={i}
            x={cx - r * 0.22}
            y={cy - r - r * 0.32}
            width={r * 0.44}
            height={r * 0.5}
            rx={r * 0.1}
            fill={url.gear}
            transform={`rotate(${a} ${cx} ${cy})`}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={r} fill={url.gear} />
      <circle cx={cx} cy={cy} r={r * 0.38} fill="#EEF2FF" />
    </>
  );
  return (
    <>
      <defs>
        <Radial
          id={ids.glass}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFFDE6'],
            [0.5, '#FFE680'],
            [1, '#FFB020'],
          ]}
        />
        <Radial
          id={ids.glow}
          stops={[
            [0, '#FFE680', 0.8],
            [1, '#FFE680', 0],
          ]}
        />
        <Linear
          id={ids.base}
          stops={[
            [0, '#B8C4E0'],
            [1, '#6E7DAE'],
          ]}
        />
        <Linear
          id={ids.gear}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#A9B8FF'],
            [1, '#5B6BD8'],
          ]}
        />
      </defs>
      <GroundShadow cy={106} rx={40} ry={5} />
      <g className="la la-spin" style={lv({ d: '6s' })}>
        {gear(92, 84, 11, 8)}
      </g>
      <g className="la la-spin-back" style={lv({ d: '4.1s' })}>
        {gear(104, 64, 7.5, 6)}
      </g>
      <circle
        className="la la-pulse"
        style={lv({ d: '2.4s', s: 1.18 })}
        cx={52}
        cy={46}
        r={34}
        fill={url.glow}
      />
      {Array.from({ length: 7 }, (_, i) => {
        const a = ((i - 3) / 7) * Math.PI - Math.PI / 2;
        return (
          <path
            key={i}
            className="la la-glow"
            style={lv({ d: '1.8s', delay: `${-i * 0.25}s`, lo: 0.2 })}
            d={`M${polar(52, 46, 30, a).join(' ')} L${polar(52, 46, 38, a).join(' ')}`}
            stroke="#FFB020"
            strokeWidth={3.4}
            strokeLinecap="round"
          />
        );
      })}
      <path
        d="M52 20 A24 24 0 0 1 66 64 Q62 68 62 74 H42 Q42 68 38 64 A24 24 0 0 1 52 20Z"
        fill={url.glass}
      />
      <path
        d="M46 72 V58 Q46 52 52 52 Q58 52 58 58 V72"
        stroke="#E08A00"
        strokeWidth={2}
        fill="none"
      />
      <rect x={41} y={74} width={22} height={6} rx={2} fill={url.base} />
      <rect x={42} y={81} width={20} height={6} rx={2} fill={url.base} />
      <rect x={46} y={88} width={12} height={5} rx={2.5} fill="#5E6B8F" />
      <Gloss d="M38 34 Q42 24 52 22 Q44 28 42 40Z" opacity={0.7} />
    </>
  );
}

export function Party() {
  const { ids, url } = useGradientIds(['pink', 'blue', 'gold'] as const);
  const balloon = (x: number, y: number, fill: string, delay: number, tilt: string) => (
    <g className="la la-bob" style={lv({ d: '3.4s', delay: `${delay}s`, amp: '-5px' })}>
      <g
        className="la la-rock"
        style={lv({ d: '4.2s', delay: `${delay}s`, amp: tilt, o: '50% 100%' })}
      >
        <path
          d={`M${x} ${y + 20} Q${x - 4} ${y + 36} ${x + 2} ${y + 50} Q${x + 6} ${y + 60} 60 104`}
          stroke="#94A3B8"
          strokeWidth={1.4}
          fill="none"
        />
        <ellipse cx={x} cy={y} rx={15} ry={18} fill={fill} />
        <path d={`M${x - 3} ${y + 18} L${x + 3} ${y + 18} L${x} ${y + 22}Z`} fill={fill} />
        <ellipse
          cx={x - 5}
          cy={y - 7}
          rx={4}
          ry={6}
          fill="#FFFFFF"
          opacity={0.55}
          transform={`rotate(20 ${x - 5} ${y - 7})`}
        />
      </g>
    </g>
  );
  const confetti = [
    [18, 20, '#FF6FA0', '3.2s', -0.2],
    [100, 14, '#4F8EF7', '3.6s', -1.4],
    [86, 40, '#FFB020', '3s', -2.2],
    [30, 46, '#7ED67A', '3.4s', -0.9],
    [62, 8, '#B07CFF', '3.8s', -2.8],
  ] as const;
  return (
    <>
      <defs>
        <Radial
          id={ids.pink}
          cx={0.4}
          cy={0.35}
          r={0.75}
          stops={[
            [0, '#FFB3CC'],
            [1, '#F0507F'],
          ]}
        />
        <Radial
          id={ids.blue}
          cx={0.4}
          cy={0.35}
          r={0.75}
          stops={[
            [0, '#B3D4FF'],
            [1, '#3B7BEA'],
          ]}
        />
        <Radial
          id={ids.gold}
          cx={0.4}
          cy={0.35}
          r={0.75}
          stops={[
            [0, '#FFF0A0'],
            [1, '#FFB020'],
          ]}
        />
      </defs>
      <GroundShadow cy={106} rx={24} ry={4} />
      {balloon(38, 40, url.blue, -1.2, '5deg')}
      {balloon(84, 38, url.gold, -2.4, '-5deg')}
      {balloon(60, 28, url.pink, 0, '3deg')}
      <path d="M56 102 L64 102 L60 106Z" fill="#94A3B8" />
      {confetti.map(([x, y, fill, d, delay]) => (
        <rect
          key={`${x}-${y}`}
          className="la la-fall"
          style={lv({ d, delay: `${delay}s`, amp: '60px', turn: '320deg' })}
          x={x}
          y={y}
          width={5}
          height={3}
          rx={1}
          fill={fill}
        />
      ))}
    </>
  );
}

export function Hotel() {
  const { ids, url } = useGradientIds(['blanket', 'pillow', 'frame', 'moon'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.blanket}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#A9C4FF'],
            [0.6, '#6F8FF2'],
            [1, '#4C6AD8'],
          ]}
        />
        <Linear
          id={ids.pillow}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE5F2'],
          ]}
        />
        <Linear
          id={ids.frame}
          stops={[
            [0, '#C99A6B'],
            [1, '#8B5E3C'],
          ]}
        />
        <Radial
          id={ids.moon}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFF8D6'],
            [1, '#FFD45E'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={46} ry={5} />
      <g className="la la-rock" style={lv({ d: '6s', amp: '6deg' })}>
        <path d="M30 12 A16 16 0 1 0 46 36 A13 13 0 1 1 30 12Z" fill={url.moon} />
      </g>
      <Twinkle x={60} y={14} r={4} fill="#FFE27A" delay={0} />
      <Twinkle x={98} y={24} r={3} fill="#FFE27A" delay={-1.2} />
      <Twinkle x={80} y={8} r={2.4} fill="#FFFFFF" delay={-0.6} />
      {['Z', 'z', 'z'].map((letter, i) => (
        <text
          key={i}
          className="la la-rise"
          style={lv({ d: '3s', delay: `${-i}s`, amp: '-22px', s: 1.3 })}
          x={70 + i * 9}
          y={52 - i * 7}
          fontSize={14 - i * 2}
          fontWeight={800}
          fontFamily="system-ui, sans-serif"
          fill="#7A55E8"
        >
          {letter}
        </text>
      ))}
      <rect x={12} y={52} width={8} height={48} rx={3} fill={url.frame} />
      <rect x={100} y={68} width={8} height={32} rx={3} fill={url.frame} />
      <rect x={14} y={78} width={92} height={14} rx={4} fill="#FFFFFF" />
      <ellipse cx={34} cy={70} rx={13} ry={7} fill={url.pillow} />
      <g className="la la-pulse" style={lv({ d: '3.6s', s: 1.03, o: '50% 100%' })}>
        <path d="M42 66 Q72 58 104 70 L104 84 Q72 88 42 84Z" fill={url.blanket} />
        <path
          d="M46 72 Q72 66 100 74"
          stroke="#FFFFFF"
          strokeWidth={1.6}
          opacity={0.5}
          fill="none"
        />
      </g>
      <Gloss d="M24 66 Q30 63 38 64 Q30 66 26 70Z" opacity={0.7} />
    </>
  );
}

export function Shopping() {
  const { ids, url } = useGradientIds(['bagA', 'bagB'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.bagA}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFB3CC'],
            [0.6, '#F06292'],
            [1, '#C2416E'],
          ]}
        />
        <Linear
          id={ids.bagB}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#A7F0D8'],
            [0.6, '#3CC79F'],
            [1, '#1F9A79'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={46} ry={6} />
      <g className="la la-rock" style={lv({ d: '3.2s', amp: '4deg', o: '50% 0%' })}>
        <path d="M30 40 Q30 24 42 24 Q54 24 54 40" stroke="#1F9A79" strokeWidth={3.6} fill="none" />
        <path d="M20 40 H64 L68 100 H16Z" fill={url.bagB} />
        <Gloss d="M24 44 H34 L30 94 H22Z" opacity={0.3} />
        <circle cx={42} cy={64} r={8} fill="#FFFFFF" opacity={0.85} />
        <path
          d="M38 64 l3 3 l5 -6"
          stroke="#1F9A79"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <g
        className="la la-rock"
        style={lv({ d: '3.2s', amp: '-5deg', delay: '-0.8s', o: '50% 0%' })}
      >
        <path d="M68 50 Q68 34 80 34 Q92 34 92 50" stroke="#C2416E" strokeWidth={3.6} fill="none" />
        <path d="M56 50 H104 L106 102 H54Z" fill={url.bagA} />
        <Gloss d="M60 54 H70 L68 96 H58Z" opacity={0.3} />
        <path
          d="M80 62 l3 7 l7 0.5 l-5.5 4.5 l2 7 l-6.5 -4 l-6.5 4 l2 -7 l-5.5 -4.5 l7 -0.5Z"
          fill="#FFE27A"
        />
        <g className="la la-rock" style={lv({ d: '1.8s', amp: '14deg', o: '50% 0%' })}>
          <path d="M98 52 L102 64" stroke="#94A3B8" strokeWidth={1.2} />
          <rect
            x={96}
            y={64}
            width={12}
            height={8}
            rx={2}
            fill="#FFFFFF"
            transform="rotate(14 102 68)"
          />
        </g>
      </g>
      <Twinkle x={20} y={24} r={5} fill="#FFE27A" delay={-0.5} />
      <Twinkle x={104} y={24} r={4} fill="#FFFFFF" delay={-1.5} />
    </>
  );
}

/** Care for access and health: a heart with a cross that beats, and a ring of calm. */
export function Care() {
  const { ids, url } = useGradientIds(['heart', 'cross'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.heart}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FF9EB5'],
            [0.55, '#F0507F'],
            [1, '#C93666'],
          ]}
        />
        <Linear
          id={ids.cross}
          stops={[
            [0, '#FFFFFF'],
            [1, '#FFE4EC'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={32} ry={5} />
      <circle
        className="la la-ripple"
        style={lv({ d: '2.6s', s: 1.4 })}
        cx={60}
        cy={58}
        r={36}
        fill="none"
        stroke="#F0507F"
        strokeWidth={2.4}
        opacity={0.35}
      />
      <g className="la la-pulse" style={lv({ d: '1.3s', s: 1.07 })}>
        <path
          d="M60 96 C40 82 20 66 20 46 C20 32 30 22 43 22 C51 22 57 26 60 33 C63 26 69 22 77 22 C90 22 100 32 100 46 C100 66 80 82 60 96Z"
          fill={url.heart}
        />
        <rect x={53} y={40} width={14} height={36} rx={4} fill={url.cross} />
        <rect x={42} y={51} width={36} height={14} rx={4} fill={url.cross} />
        <Gloss d="M28 40 Q30 28 42 27 Q34 32 32 46Z" opacity={0.55} />
      </g>
      <Twinkle x={98} y={22} r={4.5} fill="#FFFFFF" delay={-0.7} />
    </>
  );
}

/** The trip chat: a big blue bubble where someone is typing, and a reply with a heart behind it. */
export function Chat() {
  const { ids, url } = useGradientIds(['front', 'back'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.front}
          x1={0}
          y1={0}
          x2={0.4}
          y2={1}
          stops={[
            [0, '#7CC0FF'],
            [0.55, '#3B86F7'],
            [1, '#1F5FD6'],
          ]}
        />
        <Linear
          id={ids.back}
          x1={0}
          y1={0}
          x2={0.3}
          y2={1}
          stops={[
            [0, '#FFD8B0'],
            [1, '#FF9152'],
          ]}
        />
      </defs>
      <GroundShadow cy={108} rx={38} ry={5} />
      <g className="la la-bob" style={lv({ d: '3.4s', amp: '-3px', delay: '-1.2s' })}>
        <path d="M92 50 Q97 60 106 66 Q93 66 82 56Z" fill={url.back} />
        <rect x={54} y={16} width={52} height={42} rx={19} fill={url.back} />
        <path
          className="la la-pulse"
          style={lv({ d: '1.6s', s: 1.14 })}
          d="M80 47 C71 41 68 34 72 30 C75 27.5 78.5 29 80 31.5 C81.5 29 85 27.5 88 30 C92 34 89 41 80 47Z"
          fill="#FFFFFF"
        />
        <Gloss d="M62 22 Q80 17 98 21 Q96 25 92 25 Q78 22 64 27 Q60 26 62 22Z" opacity={0.4} />
      </g>
      <path d="M27 84 Q23 98 13 105 Q32 103 44 90Z" fill={url.front} />
      <rect x={12} y={40} width={74} height={54} rx={25} fill={url.front} />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          className="la la-hop"
          style={lv({ d: '1.8s', delay: `${i * 0.2}s`, amp: '-5px' })}
          cx={33 + i * 16}
          cy={67}
          r={5.5}
          fill="#FFFFFF"
        />
      ))}
      <Gloss d="M22 48 Q48 40 76 46 Q74 51 69 51 Q48 47 26 54 Q20 53 22 48Z" opacity={0.42} />
    </>
  );
}
