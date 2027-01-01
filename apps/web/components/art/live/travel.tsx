'use client';

import { Gloss, GroundShadow, Linear, lv, useGradientIds } from '../paint';
import { RoundFade, SpeedLines, Twinkle, Wheel } from '../parts';

/**
 * Live ways to get around town: a tram under its wire (a spark where they
 * touch), a taxi with its roof sign, a bicycle with a basket of flowers, and
 * a cable car swinging over snowy peaks.
 */

export function Tram() {
  const { ids, url } = useGradientIds(['body', 'glass', 'roof'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          stops={[
            [0, '#FFD873'],
            [0.6, '#F5A524'],
            [1, '#D9820F'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#CDEBFF'],
            [1, '#5E93D6'],
          ]}
        />
        <Linear
          id={ids.roof}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE3EE'],
          ]}
        />
      </defs>
      <GroundShadow cy={103} rx={50} ry={5} />
      <path d="M2 17 H118" stroke="#475569" strokeWidth={1.6} strokeLinecap="round" />
      <path d="M4 99.5 H116" stroke="#94A3B8" strokeWidth={2.4} strokeLinecap="round" />
      <SpeedLines x={0} ys={[50, 64]} />
      <g className="la la-bob" style={lv({ d: '0.5s', amp: '-1px' })}>
        <path
          d="M50 33 L61 19 L72 33"
          stroke="#334155"
          strokeWidth={2.2}
          strokeLinejoin="round"
          fill="none"
        />
        <rect x={54} y={17} width={14} height={3} rx={1.5} fill="#334155" />
        <rect x={22} y={31} width={78} height={8} rx={4} fill={url.roof} />
        <rect x={12} y={35} width={98} height={54} rx={14} fill={url.body} />
        {[19, 40, 61, 82].map((x) => (
          <rect key={x} x={x} y={43} width={17} height={20} rx={4.5} fill={url.glass} />
        ))}
        <path
          d="M21 45 l5 0 l-7 16 l-1.5 0Z M42 45 l5 0 l-7 16 l-1.5 0Z M63 45 l5 0 l-7 16 l-1.5 0Z M84 45 l5 0 l-7 16 l-1.5 0Z"
          fill="#FFFFFF"
          opacity={0.3}
        />
        <rect x={12} y={68} width={98} height={5} fill="#FFFFFF" opacity={0.9} />
        <rect x={12} y={81} width={98} height={8} rx={4} fill="#9A5B0B" opacity={0.45} />
        <circle cx={104} cy={77} r={3.2} fill="#FFF3B0" />
        <rect x={13} y={74} width={4} height={5} rx={1.5} fill="#FF7A6B" />
        <Gloss d="M24 37 H98 Q104 37 106 41 H16 Q18 37 24 37Z" opacity={0.5} />
      </g>
      <Wheel cx={32} cy={92} r={7.5} />
      <Wheel cx={90} cy={92} r={7.5} />
      <Twinkle x={61} y={17} r={4.5} fill="#FFE27A" delay={-0.4} duration={1.4} />
    </>
  );
}

export function Taxi() {
  const { ids, url } = useGradientIds(['body', 'glass', 'sign'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          stops={[
            [0, '#FFE680'],
            [0.6, '#F7C21B'],
            [1, '#D99F06'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#CDEBFF'],
            [1, '#6FA8E8'],
          ]}
        />
        <Linear
          id={ids.sign}
          stops={[
            [0, '#FFFFFF'],
            [1, '#E2E8F0'],
          ]}
        />
      </defs>
      <GroundShadow cy={96} rx={46} ry={6} />
      <SpeedLines x={0} ys={[54, 66, 78]} />
      <g className="la la-bob" style={lv({ d: '0.4s', amp: '-1px' })}>
        <rect x={52} y={30} width={22} height={10} rx={3.5} fill={url.sign} />
        <rect
          className="la la-glow"
          style={lv({ d: '1.6s', lo: '0.45' })}
          x={56}
          y={33}
          width={14}
          height={4}
          rx={2}
          fill="#FFB020"
        />
        <path
          d="M12 76 Q12 64 24 62 L36 60 L46 44 Q50 40 58 40 L80 40 Q88 40 92 46 L102 60 Q110 62 110 72 L110 80 Q110 84 106 84 L16 84 Q12 84 12 80Z"
          fill={url.body}
        />
        <path d="M48 47 Q51 44 56 44 L66 44 L66 59 L40 59Z" fill={url.glass} />
        <path d="M70 44 L80 44 Q86 44 89 49 L95 59 L70 59Z" fill={url.glass} />
        <Gloss d="M50 46 l6 0 l-8 12 l-4 0Z" opacity={0.5} />
        {[22, 34, 46, 58, 70, 82, 94].map((x, i) => (
          <rect
            key={x}
            x={x}
            y={i % 2 ? 71 : 67}
            width={6}
            height={4}
            fill="#1F2937"
            opacity={0.85}
          />
        ))}
        <rect x={104} y={66} width={6} height={5} rx={2} fill="#FFF3B0" />
        <rect x={12} y={66} width={5} height={5} rx={2} fill="#FF7A6B" />
        <Gloss d="M28 64 H98 Q102 64 103 66 H24 Q25 64 28 64Z" opacity={0.45} />
      </g>
      <Wheel cx={34} cy={84} />
      <Wheel cx={88} cy={84} />
    </>
  );
}

export function Bike() {
  const { ids, url } = useGradientIds(['frame', 'basket'] as const);
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy={80} r={18} fill="none" stroke="#1F2937" strokeWidth={5} />
      <circle cx={cx} cy={80} r={14.5} fill="none" stroke="#CBD5E1" strokeWidth={1.4} />
      <g className="la la-spin" style={lv({ d: '1s' })}>
        <path
          d={`M${cx - 14} 80 H${cx + 14} M${cx - 7} ${80 - 12.1} L${cx + 7} ${80 + 12.1} M${cx - 7} ${80 + 12.1} L${cx + 7} ${80 - 12.1}`}
          stroke="#94A3B8"
          strokeWidth={1.3}
          strokeLinecap="round"
        />
      </g>
      <circle cx={cx} cy={80} r={2.6} fill="#64748B" />
    </g>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.frame}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#5FE0BE'],
            [1, '#169C7A'],
          ]}
        />
        <Linear
          id={ids.basket}
          stops={[
            [0, '#F8DC9A'],
            [1, '#D9A24A'],
          ]}
        />
      </defs>
      <GroundShadow cy={100} rx={46} ry={5} />
      <SpeedLines x={0} ys={[48, 60]} />
      <g className="la la-bob" style={lv({ d: '0.55s', amp: '-1px' })}>
        {wheel(30)}
        {wheel(90)}
        <path
          d="M30 80 L50 54 L80 54 L90 80 M50 54 L60 80 L30 80 M60 80 L80 54"
          stroke={url.frame}
          strokeWidth={5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path d="M50 54 L46 43" stroke="#334155" strokeWidth={3.2} strokeLinecap="round" />
        <path d="M37 41 Q46 37 54 41 Q46 45 37 41Z" fill="#334155" />
        <path
          d="M80 54 L77 38 M71 37 Q77 35 84 37"
          stroke="#334155"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
        <g className="la la-spin" style={lv({ d: '1.4s' })}>
          <path
            d="M60 80 L66 87 M60 80 L54 73"
            stroke="#334155"
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
        <circle cx={60} cy={80} r={4} fill="#334155" />
        <g className="la la-rock" style={lv({ d: '2.6s', amp: '6deg', o: '50% 100%' })}>
          <circle cx={88} cy={31} r={3.6} fill="#FF8FB1" />
          <circle cx={95} cy={29} r={3.4} fill="#FFD166" />
          <circle cx={101} cy={32} r={3.6} fill="#FF8FB1" />
          <path
            d="M92 34 q-2 -5 2 -8 M99 35 q2 -4 -1 -8"
            stroke="#2E9E4F"
            strokeWidth={1.6}
            fill="none"
          />
        </g>
        <path d="M84 35 H106 L103 50 H87Z" fill={url.basket} />
        <path
          d="M86 40 H104 M87 45 H103 M91 35 V50 M96 35 V50 M101 35 V50"
          stroke="#B97E2A"
          strokeWidth={1}
          opacity={0.6}
        />
        <Gloss d="M54 56 L76 56 L75 58 L53 58Z" opacity={0.5} />
      </g>
    </>
  );
}

export function CableCar() {
  const { ids, url } = useGradientIds(['cabin', 'glass', 'peak'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.cabin}
          stops={[
            [0, '#FF9B8A'],
            [0.6, '#F0503F'],
            [1, '#C93A2E'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#E2F3FF'],
            [1, '#7DB4EC'],
          ]}
        />
        <Linear
          id={ids.peak}
          stops={[
            [0, '#B9C9F2'],
            [1, '#7F93D6'],
          ]}
        />
      </defs>
      <RoundFade>
        <path d="M-4 124 V106 L30 66 L50 86 L78 54 L124 104 V124Z" fill={url.peak} />
        <path d="M30 66 L39 75 L34 74 L28 79 L22 75.5Z" fill="#FFFFFF" />
        <path d="M78 54 L91 68 L85 67 L78 73 L72 68 L66 68Z" fill="#FFFFFF" />
        <path d="M-4 124 V108 Q30 92 60 100 T124 98 V124Z" fill="#FFFFFF" />
      </RoundFade>
      <path d="M-2 34 L122 16" stroke="#334155" strokeWidth={1.8} strokeLinecap="round" />
      <g className="la la-rock" style={lv({ d: '3.2s', amp: '5deg', o: '50% 0%' })}>
        <rect x={53} y={22} width={14} height={5} rx={2.5} fill="#334155" />
        <path d="M60 27 V40" stroke="#334155" strokeWidth={2.4} />
        <rect x={40} y={38} width={40} height={6} rx={3} fill="#FFFFFF" />
        <rect x={38} y={42} width={44} height={38} rx={10} fill={url.cabin} />
        <rect x={43} y={48} width={15} height={14} rx={3.5} fill={url.glass} />
        <rect x={62} y={48} width={15} height={14} rx={3.5} fill={url.glass} />
        <path
          d="M45 50 l4 0 l-5 10 l-1.5 0Z M64 50 l4 0 l-5 10 l-1.5 0Z"
          fill="#FFFFFF"
          opacity={0.45}
        />
        <rect x={38} y={68} width={44} height={4} fill="#FFFFFF" opacity={0.85} />
        <Gloss d="M44 44 H76 Q80 44 80 47 H40 Q40 44 44 44Z" opacity={0.45} />
      </g>
      <Twinkle x={20} y={48} r={3.5} delay={-0.8} />
      <Twinkle x={102} y={40} r={3} delay={-1.6} />
    </>
  );
}
