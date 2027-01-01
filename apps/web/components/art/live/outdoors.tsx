'use client';

import { Gloss, GroundShadow, Linear, lv, polar, Radial, useGradientIds } from '../paint';
import { Bird, Flame, MovingWater, RoundFade, Twinkle } from '../parts';

/**
 * Live outdoors: a robin on a birch twig while gulls pass (bird watching),
 * a summit flag in the wind, a beach in the sun, a kayak paddling, a
 * campfire, the northern lights and footsteps along a trail.
 */

export function Birdwatching() {
  const { ids, url } = useGradientIds(['branch', 'leaf', 'body', 'breast', 'sun'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.branch}
          stops={[
            [0, '#F5F1EA'],
            [1, '#CFC6B8'],
          ]}
        />
        <Linear
          id={ids.leaf}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#B4F08E'],
            [1, '#4CB35A'],
          ]}
        />
        <Radial
          id={ids.body}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#A08A7A'],
            [1, '#5E4A3E'],
          ]}
        />
        <Radial
          id={ids.breast}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFC08A'],
            [1, '#F2732E'],
          ]}
        />
        <Radial
          id={ids.sun}
          stops={[
            [0, '#FFF3B0'],
            [1, '#FFC94A'],
          ]}
        />
      </defs>
      <circle
        className="la la-pulse"
        style={lv({ d: '4s', s: 1.06 })}
        cx={92}
        cy={28}
        r={11}
        fill={url.sun}
      />
      <Bird
        x={20}
        y={24}
        scale={0.9}
        motion={lv({ d: '6s', x0: '-30px', x1: '70px', y1: '-6px' })}
      />
      <Bird
        x={40}
        y={36}
        scale={0.7}
        motion={lv({ d: '6s', delay: '-2s', x0: '-40px', x1: '80px', y1: '-10px' })}
      />
      <Bird
        x={64}
        y={18}
        scale={0.6}
        motion={lv({ d: '7s', delay: '-4.5s', x0: '-70px', x1: '50px', y1: '4px' })}
      />
      <g className="la la-rock" style={lv({ d: '5s', amp: '2.5deg', o: '0% 50%' })}>
        <path
          d="M2 92 Q40 84 70 82 Q96 80 116 70"
          stroke={url.branch}
          strokeWidth={6}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M14 90 h4 M34 87 h5 M58 83 h4 M86 79 h4"
          stroke="#3B3B3B"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <path
          className="la la-rock"
          style={lv({ d: '2.4s', amp: '10deg', o: '0% 100%' })}
          d="M96 77 Q104 62 116 62 Q110 76 96 77Z"
          fill={url.leaf}
        />
        <path
          className="la la-rock"
          style={lv({ d: '2.8s', amp: '-8deg', delay: '-1s', o: '100% 100%' })}
          d="M24 89 Q16 76 4 78 Q10 90 24 89Z"
          fill={url.leaf}
        />
        <g className="la la-hop" style={lv({ d: '3s', amp: '-4px' })}>
          <path
            className="la la-rock"
            style={lv({ d: '1.5s', amp: '12deg', o: '100% 0%' })}
            d="M38 74 L22 80 L26 72Z"
            fill="#4E3B30"
          />
          <ellipse cx={50} cy={70} rx={15} ry={12} fill={url.body} />
          <ellipse cx={56} cy={73} rx={9} ry={8.5} fill={url.breast} />
          <path d="M42 66 Q50 62 56 68 Q48 70 42 66Z" fill="#4E3B30" opacity={0.7} />
          <g className="la la-rock" style={lv({ d: '2.2s', amp: '8deg', o: '30% 80%' })}>
            <circle cx={60} cy={58} r={8.5} fill={url.body} />
            <path d="M62 62 Q66 64 66 58 Q63 59 62 62Z" fill={url.breast} />
            <path d="M67 57 L73 58.5 L67 60.5Z" fill="#F5B700" />
            <circle
              className="la la-blink"
              style={lv({ d: '3.6s', delay: '-1.2s' })}
              cx={62.5}
              cy={56}
              r={1.6}
              fill="#1A2350"
            />
            <circle cx={63} cy={55.4} r={0.5} fill="#FFFFFF" />
          </g>
          <path d="M48 81 v4 M53 81 v4" stroke="#6B4F3A" strokeWidth={1.6} strokeLinecap="round" />
          <Gloss d="M40 64 Q46 60 52 60 Q46 62 42 68Z" opacity={0.35} />
        </g>
      </g>
    </>
  );
}

export function Hiking() {
  const { ids, url } = useGradientIds(['far', 'near', 'sun', 'path'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.far}
          stops={[
            [0, '#C9C4FF'],
            [1, '#8E86E8'],
          ]}
        />
        <Linear
          id={ids.near}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8DE3B5'],
            [1, '#2FA66E'],
          ]}
        />
        <Radial
          id={ids.sun}
          stops={[
            [0, '#FFF3B0'],
            [1, '#FFB547'],
          ]}
        />
        <Linear
          id={ids.path}
          stops={[
            [0, '#FFF6DC'],
            [1, '#F2D89A'],
          ]}
        />
      </defs>
      <circle
        className="la la-pulse"
        style={lv({ d: '4.5s', s: 1.08 })}
        cx={88}
        cy={30}
        r={13}
        fill={url.sun}
      />
      <g
        className="la la-cross"
        style={lv({ d: '9s', x0: '40px', x1: '-80px' })}
        fill="#FFFFFF"
        opacity={0.9}
      >
        <circle cx={70} cy={22} r={6} />
        <circle cx={78} cy={19} r={7.5} />
        <rect x={65} y={21} width={22} height={7} rx={3.5} />
      </g>
      <path d="M2 96 L36 42 L54 64 L70 46 L118 96Z" fill={url.far} />
      <path d="M36 42 L44 54 L40 52 L36 56 L32 52 L28 55Z" fill="#FFFFFF" />
      <path d="M10 104 L58 30 L110 104Z" fill={url.near} />
      <path d="M58 30 L68 46 L63 43 L58 48 L53 43 L48 46Z" fill="#FFFFFF" />
      <Gloss d="M58 34 L52 44 L34 74 L40 64Z" opacity={0.35} />
      <path
        d="M56 102 Q70 92 60 84 Q50 76 64 68 Q74 62 62 54 Q57 50 59 46"
        stroke={url.path}
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeDasharray="5 4"
        fill="none"
      />
      <rect x={57.5} y={14} width={2} height={18} rx={1} fill="#475569" />
      <path
        className="la la-wave"
        style={lv({ d: '0.9s', amp: '-14deg', o: '0% 50%' })}
        d="M59.5 15 L74 18.5 L59.5 23Z"
        fill="#FF6B5A"
      />
      {(
        [
          [22, 98],
          [96, 96],
        ] as const
      ).map(([x, y]) => (
        <g key={x} className="la la-rock" style={lv({ d: '3.4s', amp: '4deg', o: '50% 100%' })}>
          <path
            d={`M${x} ${y - 20} L${x + 7} ${y - 6} L${x - 7} ${y - 6}Z M${x} ${y - 14} L${x + 8} ${y} L${x - 8} ${y}Z`}
            fill="#1F8A57"
          />
        </g>
      ))}
    </>
  );
}

export function Beach() {
  const { ids, url } = useGradientIds(['sun', 'sand', 'water', 'umbrella'] as const);
  return (
    <>
      <defs>
        <Radial
          id={ids.sun}
          stops={[
            [0, '#FFF7C2'],
            [1, '#FFC23A'],
          ]}
        />
        <Linear
          id={ids.sand}
          stops={[
            [0, '#FFE9B8'],
            [1, '#F4C978'],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#5CC4EE'],
            [1, '#2F95D0'],
          ]}
        />
        <Linear
          id={ids.umbrella}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#FF6B8A'],
            [1, '#E0436F'],
          ]}
        />
      </defs>
      <g className="la la-spin" style={lv({ d: '18s' })}>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <path
              key={i}
              d={`M${polar(28, 28, 17, a).join(' ')} L${polar(28, 28, 23, a).join(' ')}`}
              stroke="#FFC23A"
              strokeWidth={3}
              strokeLinecap="round"
            />
          );
        })}
      </g>
      <circle
        className="la la-pulse"
        style={lv({ d: '3.6s', s: 1.06 })}
        cx={28}
        cy={28}
        r={12}
        fill={url.sun}
      />
      <RoundFade>
        <path d="M0 70 H120 V86 H0Z" fill={url.water} />
        <g className="la la-drift" style={lv({ d: '3s', amp: '-32px' })}>
          <path
            d="M-32 70 q8 -5 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            fill="none"
            opacity={0.9}
          />
        </g>
        <path d="M0 84 Q40 76 76 82 Q100 86 120 80 V120 H0Z" fill={url.sand} />
      </RoundFade>
      <g className="la la-rock" style={lv({ d: '4s', amp: '3deg', o: '50% 100%' })}>
        <path d="M82 98 L76 44" stroke="#6B4F3A" strokeWidth={2.6} strokeLinecap="round" />
        <path
          d="M50 48 Q74 24 104 40 Q90 40 82 46 Q72 40 64 46 Q58 42 50 48Z"
          fill={url.umbrella}
        />
        <path
          d="M64 46 Q70 32 77 31 M82 46 Q84 34 77 31"
          stroke="#FFFFFF"
          strokeWidth={4}
          fill="none"
          opacity={0.85}
        />
      </g>
      <g className="la la-hop" style={lv({ d: '2s', amp: '-10px' })}>
        <circle cx={36} cy={92} r={9} fill="#FFFFFF" />
        <path d="M27 92 A9 9 0 0 1 36 83 V92Z" fill="#4F8EF7" />
        <path d="M45 92 A9 9 0 0 1 36 101 V92Z" fill="#FF6B5A" />
        <path d="M36 83 A9 9 0 0 1 45 92 H36Z" fill="#FFC23A" />
        <circle cx={33} cy={88} r={2.2} fill="#FFFFFF" opacity={0.8} />
      </g>
    </>
  );
}

export function Kayak() {
  const { ids, url } = useGradientIds(['hull', 'water', 'vest'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.hull}
          stops={[
            [0, '#FFD27A'],
            [1, '#FF8A1C'],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#6CC8F2'],
            [1, '#6CC8F2', 0],
          ]}
        />
        <Linear
          id={ids.vest}
          stops={[
            [0, '#FF7A6B'],
            [1, '#E2453A'],
          ]}
        />
      </defs>
      <Bird
        x={90}
        y={20}
        scale={0.7}
        motion={lv({ d: '7s', x0: '30px', x1: '-90px', y1: '6px' })}
      />
      {[0, 1].map((i) => (
        <ellipse
          key={i}
          className="la la-ripple"
          style={lv({ d: '2.4s', delay: `${-i * 1.2}s`, s: 1.5 })}
          cx={60}
          cy={82}
          rx={44}
          ry={6}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.6}
        />
      ))}
      <g className="la la-bob" style={lv({ d: '2.4s', amp: '-2.5px' })}>
        <g
          className="la la-rock"
          style={lv({ d: '2.4s', amp: '2deg', delay: '-0.6s', o: '50% 90%' })}
        >
          <path d="M8 76 Q60 64 112 76 Q60 90 8 76Z" fill={url.hull} />
          <path
            d="M14 75 Q60 66 106 75"
            stroke="#FFFFFF"
            strokeWidth={1.6}
            opacity={0.7}
            fill="none"
          />
          <ellipse cx={60} cy={72} rx={12} ry={3.5} fill="#B85A10" />
          <path d="M51 72 Q50 54 60 52 Q70 54 69 72Z" fill={url.vest} />
          <circle cx={60} cy={44} r={8} fill="#FFD9BE" />
          <path d="M52 42 Q53 34 60 34 Q67 34 68 42 Q60 38 52 42Z" fill="#FFB547" />
          <g className="la la-rock" style={lv({ d: '1.2s', amp: '22deg', o: '50% 50%' })}>
            <path d="M26 72 L94 46" stroke="#5B6B8C" strokeWidth={3} strokeLinecap="round" />
            <ellipse cx={24} cy={73} rx={7} ry={3.5} fill="#4F8EF7" transform="rotate(-21 24 73)" />
            <ellipse cx={96} cy={45} rx={7} ry={3.5} fill="#4F8EF7" transform="rotate(-21 96 45)" />
          </g>
          <Gloss d="M20 74 Q40 70 60 69 Q40 72 22 76Z" opacity={0.5} />
        </g>
      </g>
      <MovingWater fill={url.water} y={84} crestY={96} />
    </>
  );
}

export function Campfire() {
  const { ids, url } = useGradientIds(['glow', 'log', 'stone'] as const);
  return (
    <>
      <defs>
        <Radial
          id={ids.glow}
          stops={[
            [0, '#FFC94A', 0.7],
            [1, '#FF7A1A', 0],
          ]}
        />
        <Linear
          id={ids.log}
          stops={[
            [0, '#B9773F'],
            [1, '#7A4520'],
          ]}
        />
        <Radial
          id={ids.stone}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#D6DCEB'],
            [1, '#8592B3'],
          ]}
        />
      </defs>
      <ellipse
        className="la la-pulse"
        style={lv({ d: '1.6s', s: 1.12 })}
        cx={60}
        cy={84}
        rx={50}
        ry={26}
        fill={url.glow}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <circle
          key={i}
          className="la la-rise"
          style={lv({ d: '2.2s', delay: `${-i * 0.45}s`, amp: `${-30 - (i % 3) * 8}px`, s: 0.5 })}
          cx={50 + i * 5}
          cy={50}
          r={1.8}
          fill="#FFD27A"
        />
      ))}
      <Flame x={60} y={88} size={1.45} />
      <Flame x={48} y={88} size={0.8} delay={-0.4} />
      <Flame x={73} y={88} size={0.85} delay={-0.7} />
      <rect
        x={28}
        y={84}
        width={64}
        height={11}
        rx={5.5}
        fill={url.log}
        transform="rotate(12 60 90)"
      />
      <rect
        x={28}
        y={84}
        width={64}
        height={11}
        rx={5.5}
        fill={url.log}
        transform="rotate(-12 60 90)"
      />
      <circle cx={30} cy={84} r={4} fill="#F2D2A9" transform="rotate(-12 60 90)" />
      <circle cx={90} cy={84} r={4} fill="#F2D2A9" transform="rotate(12 60 90)" />
      {[18, 32, 88, 102].map((x, i) => (
        <ellipse key={x} cx={x} cy={100 - (i % 2) * 2} rx={8} ry={5.5} fill={url.stone} />
      ))}
    </>
  );
}

export function Aurora() {
  const { ids, url } = useGradientIds(['sky', 'clip', 'bandA', 'bandB', 'snow'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.sky}
          stops={[
            [0, '#1A2350'],
            [1, '#3A3F8F'],
          ]}
        />
        <clipPath id={ids.clip}>
          <circle cx={60} cy={58} r={46} />
        </clipPath>
        <Linear
          id={ids.bandA}
          stops={[
            [0, '#7CF5C4', 0],
            [0.5, '#5CF2B0', 0.85],
            [1, '#B07CFF', 0],
          ]}
        />
        <Linear
          id={ids.bandB}
          stops={[
            [0, '#B07CFF', 0],
            [0.6, '#C48CFF', 0.75],
            [1, '#5CF2B0', 0],
          ]}
        />
        <Linear
          id={ids.snow}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE6F5'],
          ]}
        />
      </defs>
      <GroundShadow cy={108} rx={38} ry={5} />
      <circle cx={60} cy={58} r={46} fill={url.sky} />
      <g clipPath={url.clip}>
        <g className="la la-wave" style={lv({ d: '5s', amp: '6deg', o: '50% 100%' })}>
          <path
            d="M6 64 Q30 20 60 40 Q86 56 114 22 V54 Q88 84 60 66 Q30 48 6 92Z"
            fill={url.bandA}
          />
        </g>
        <g
          className="la la-wave"
          style={lv({ d: '6.5s', amp: '-7deg', delay: '-2s', o: '50% 100%' })}
        >
          <path
            d="M6 40 Q36 30 58 50 Q80 66 114 44 V62 Q84 84 58 66 Q34 48 6 60Z"
            fill={url.bandB}
          />
        </g>
        <Twinkle x={24} y={30} r={2.6} delay={0} />
        <Twinkle x={84} y={22} r={3} delay={-0.8} />
        <Twinkle x={98} y={46} r={2.2} delay={-1.6} />
        <Twinkle x={44} y={18} r={2} delay={-1.1} />
        <path d="M6 92 Q34 72 62 84 Q90 70 114 86 V110 H6Z" fill={url.snow} />
        {[30, 40, 86].map((x, i) => (
          <path
            key={x}
            d={`M${x} ${74 + i * 2} L${x + 6} ${86 + i * 2} L${x - 6} ${86 + i * 2}Z M${x} ${80 + i * 2} L${x + 7} ${92 + i * 2} L${x - 7} ${92 + i * 2}Z`}
            fill="#1F5F57"
          />
        ))}
      </g>
      <circle cx={60} cy={58} r={46} fill="none" stroke="#FFFFFF" strokeWidth={2.5} opacity={0.8} />
      <Gloss d="M24 34 Q36 16 58 12 Q38 22 30 40Z" opacity={0.25} />
    </>
  );
}

export function Walk() {
  const { ids, url } = useGradientIds(['trail', 'pin', 'tree'] as const);
  const steps = [
    [25, 98, -30],
    [34, 92, -30],
    [40, 80, -35],
    [50, 76, -35],
    [58, 68, -40],
    [66, 63, -40],
    [75, 57, -20],
  ] as const;
  return (
    <>
      <defs>
        <Linear
          id={ids.trail}
          stops={[
            [0, '#FFF1D0'],
            [1, '#F2D08A'],
          ]}
        />
        <Linear
          id={ids.pin}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FF9E7A'],
            [1, '#E2453A'],
          ]}
        />
        <Linear
          id={ids.tree}
          stops={[
            [0, '#9BE3A8'],
            [1, '#3FB565'],
          ]}
        />
      </defs>
      <GroundShadow cy={106} rx={48} ry={6} />
      <path
        d="M22 102 Q36 94 42 82 Q48 70 62 65 Q76 59 80 50"
        stroke={url.trail}
        strokeWidth={15}
        strokeLinecap="round"
        fill="none"
      />
      {steps.map(([x, y, angle], i) => (
        // The turn sits on its own group: a live part's transform origin is its own box.
        <g key={i} transform={`rotate(${angle} ${x} ${y})`}>
          <ellipse
            className="la la-appear"
            style={lv({ d: '2.8s', delay: `${-2.8 + i * 0.3}s` })}
            cx={x}
            cy={y}
            rx={2.4}
            ry={3.8}
            fill="#B9864A"
          />
        </g>
      ))}
      {(
        [
          [100, 84],
          [18, 60],
        ] as const
      ).map(([x, y], i) => (
        <g
          key={x}
          className="la la-rock"
          style={lv({ d: '3.6s', amp: '3deg', delay: `${-i}s`, o: '50% 100%' })}
        >
          <rect x={x - 1.5} y={y} width={3} height={12} rx={1.5} fill="#8B5E3C" />
          <circle cx={x} cy={y - 4} r={10} fill={url.tree} />
          <circle cx={x - 3} cy={y - 7} r={3} fill="#FFFFFF" opacity={0.35} />
        </g>
      ))}
      <g className="la la-hop" style={lv({ d: '2.4s', amp: '-6px' })}>
        <path d="M81 50 C81 50 67 36 67 26 A14 14 0 1 1 95 26 C95 36 81 50 81 50Z" fill={url.pin} />
        <circle cx={81} cy={26} r={6} fill="#FFFFFF" />
        <Gloss d="M71 22 Q75 14 83 13 Q75 17 73 26Z" opacity={0.45} />
      </g>
    </>
  );
}
