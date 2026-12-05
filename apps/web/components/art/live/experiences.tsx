'use client';

import { Gloss, GroundShadow, Linear, lv, polar, Radial, useGradientIds } from '../paint';
import { MovingWater, Steam, Twinkle } from '../parts';

/**
 * Live experiences: a zoo where the giraffe nods and the elephant flaps its
 * ear, an aquarium with fish swimming by, a turning Ferris wheel, a museum
 * with a banner in the breeze, a concert with sweeping lights, a spa and a
 * lakeside sauna.
 */

export function Zoo() {
  const { ids, url } = useGradientIds(['giraffe', 'neck', 'elephant', 'ear', 'grass'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.giraffe}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFE39A'],
            [1, '#F2A93B'],
          ]}
        />
        <Linear
          id={ids.neck}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#FFE7A8'],
            [1, '#F0A53A'],
          ]}
        />
        <Linear
          id={ids.elephant}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#C9D2EE'],
            [0.6, '#98A6D4'],
            [1, '#7383BD'],
          ]}
        />
        <Linear
          id={ids.ear}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#B4BFE6'],
            [1, '#7F8EC6'],
          ]}
        />
        <Linear
          id={ids.grass}
          stops={[
            [0, '#9BE3A8'],
            [1, '#4CC36A'],
          ]}
        />
      </defs>
      <ellipse cx={60} cy={102} rx={54} ry={9} fill={url.grass} />
      <path
        d="M10 100 q2 -6 4 0 M18 101 q2 -5 4 0 M100 101 q2 -6 4 0 M108 100 q2 -5 4 0"
        stroke="#2E9E4F"
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
      />

      {/* Giraffe, behind, facing the elephant. */}
      <path
        className="la la-rock"
        style={lv({ d: '2.4s', amp: '14deg', o: '50% 0%' })}
        d="M17 66 Q13 74 15 82"
        stroke="#C9782A"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      {[20, 25, 35, 40].map((x) => (
        <rect key={x} x={x} y={72} width={3.6} height={28} rx={1.8} fill="#E89B33" />
      ))}
      <ellipse cx={30} cy={70} rx={15} ry={9.5} fill={url.giraffe} />
      <circle cx={24} cy={68} r={3} fill="#D9822C" opacity={0.75} />
      <circle cx={33} cy={73} r={2.6} fill="#D9822C" opacity={0.75} />
      <circle cx={37} cy={66} r={2.2} fill="#D9822C" opacity={0.75} />
      <g className="la la-rock" style={lv({ d: '4.2s', amp: '5deg', o: '30% 100%' })}>
        <path d="M33 68 L39 26 L47 26 L42 70Z" fill={url.neck} />
        <circle cx={41} cy={52} r={2.2} fill="#D9822C" opacity={0.75} />
        <circle cx={42} cy={40} r={2} fill="#D9822C" opacity={0.75} />
        <path d="M38 30 Q40 48 37 64" stroke="#C9782A" strokeWidth={2} strokeDasharray="2 3" />
        <path
          d="M43 18 l-1 -7 M49 18 l1 -7"
          stroke="#C9782A"
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <circle cx={42} cy={11} r={2} fill="#8B4E1E" />
        <circle cx={50} cy={11} r={2} fill="#8B4E1E" />
        <path
          className="la la-wave"
          style={lv({ d: '1.6s', amp: '18deg', o: '100% 50%' })}
          d="M40 20 Q33 17 34 21 Q37 23 41 22Z"
          fill="#F2A93B"
        />
        <ellipse cx={48} cy={22} rx={9} ry={6.5} fill={url.giraffe} transform="rotate(12 48 22)" />
        <ellipse cx={55} cy={25} rx={4.6} ry={3.6} fill="#FFE7B8" />
        <ellipse
          className="la la-blink"
          style={lv({ d: '4.4s', delay: '-1s' })}
          cx={48.5}
          cy={20}
          rx={1.5}
          ry={1.7}
          fill="#1A2350"
        />
        <Gloss d="M41 30 L44 30 L41 56Z" opacity={0.35} />
      </g>

      {/* Elephant, in front, facing left. */}
      {[70, 80, 94, 104].map((x) => (
        <rect key={x} x={x} y={80} width={9} height={20} rx={4} fill="#8A98CC" />
      ))}
      <path
        className="la la-rock"
        style={lv({ d: '2.8s', amp: '12deg', o: '0% 0%' })}
        d="M110 72 Q116 78 113 86"
        stroke="#7383BD"
        strokeWidth={2.4}
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx={90} cy={74} rx={23} ry={16} fill={url.elephant} />
      <Gloss d="M74 64 Q86 58 100 60 Q86 62 78 70Z" opacity={0.4} />
      <g className="la la-rock" style={lv({ d: '3.6s', amp: '9deg', o: '50% 0%' })}>
        <path d="M60 74 Q54 82 55 92 Q56 98 61 97 Q63 95 61 93 Q59 86 65 80Z" fill={url.elephant} />
        <circle cx={59} cy={96} r={1.6} fill="#5E6DA8" />
      </g>
      <circle cx={66} cy={68} r={13} fill={url.elephant} />
      <path
        d="M61 77 Q56 80 57 84"
        stroke="#FFFFFF"
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
      <ellipse
        className="la la-blink"
        style={lv({ d: '5s', delay: '-2.6s' })}
        cx={62}
        cy={65}
        rx={1.7}
        ry={1.9}
        fill="#1A2350"
      />
      <g className="la la-billow" style={lv({ d: '2.2s', s: 0.82, o: '0% 50%' })}>
        <path d="M72 56 Q90 52 88 70 Q86 84 72 80Z" fill={url.ear} />
        <path d="M75 61 Q86 59 84 70 Q83 78 75 76Z" fill="#F7B6CA" opacity={0.65} />
      </g>

      {/* A small bird riding on the elephant's back. */}
      <g className="la la-hop" style={lv({ d: '2.6s', amp: '-5px', delay: '-0.8s' })}>
        <ellipse cx={98} cy={55} rx={5} ry={4} fill="#4F8EF7" />
        <circle cx={102} cy={52} r={2.8} fill="#4F8EF7" />
        <path d="M104.5 52 l3 0.8 l-3 0.8Z" fill="#FFB020" />
        <circle cx={102.6} cy={51.4} r={0.8} fill="#1A2350" />
        <path d="M93 54 l-4 -2 l1 3Z" fill="#2F6FE8" />
      </g>
    </>
  );
}

export function Aquarium() {
  const { ids, url } = useGradientIds(['water', 'sand', 'clip', 'fishA', 'fishB', 'weed'] as const);
  const fish = (fill: string, stripe: string) => (
    <>
      <path d="M0 0 Q10 -9 20 0 Q10 9 0 0Z" fill={fill} />
      <path d="M18 0 L27 -6 L25 0 L27 6Z" fill={fill} />
      <path d="M8 -6 Q10 0 8 6" stroke={stripe} strokeWidth={2} fill="none" />
      <circle cx={5} cy={-1.5} r={1.5} fill="#1A2350" />
    </>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.water}
          stops={[
            [0, '#BDF1FF'],
            [0.5, '#6CCDF0'],
            [1, '#2F95D0'],
          ]}
        />
        <Linear
          id={ids.sand}
          stops={[
            [0, '#FFE7B0'],
            [1, '#F2C66B'],
          ]}
        />
        <clipPath id={ids.clip}>
          <rect x={14} y={24} width={92} height={72} rx={16} />
        </clipPath>
        <Linear
          id={ids.fishA}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFB067'],
            [1, '#FF6A1A'],
          ]}
        />
        <Linear
          id={ids.fishB}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8FA8FF'],
            [1, '#4F5FE0'],
          ]}
        />
        <Linear
          id={ids.weed}
          stops={[
            [0, '#7FE08F'],
            [1, '#26A55A'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={46} ry={6} />
      <rect x={14} y={24} width={92} height={72} rx={16} fill={url.water} />
      <g clipPath={url.clip}>
        <path d="M14 86 Q40 78 66 84 T106 82 V100 H14Z" fill={url.sand} />
        <path
          className="la la-rock"
          style={lv({ d: '3s', amp: '7deg', o: '50% 100%' })}
          d="M30 88 Q24 74 30 62 Q36 50 30 40 Q40 52 36 64 Q32 76 36 88Z"
          fill={url.weed}
        />
        <path
          className="la la-rock"
          style={lv({ d: '3.6s', amp: '6deg', delay: '-1.4s', o: '50% 100%' })}
          d="M88 86 Q84 76 90 66 Q94 58 90 50 Q99 60 95 70 Q92 78 94 86Z"
          fill={url.weed}
        />
        <g className="la la-cross" style={lv({ d: '7s', x0: '58px', x1: '-70px', y1: '-4px' })}>
          <g transform="translate(52 50)">{fish(url.fishA, '#FFFFFF')}</g>
        </g>
        <g
          className="la la-cross"
          style={lv({ d: '9s', delay: '-4.5s', x0: '60px', x1: '-80px', y1: '5px' })}
        >
          <g transform="translate(58 70) scale(0.8)">{fish(url.fishB, '#FFE27A')}</g>
        </g>
        {[0, 1, 2, 3].map((i) => (
          <circle
            key={i}
            className="la la-rise"
            style={lv({ d: '2.8s', delay: `${-i * 0.7}s`, amp: '-40px', s: 1.3 })}
            cx={70 + (i % 2) * 5}
            cy={80}
            r={2 + (i % 2)}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={1.4}
            opacity={0.9}
          />
        ))}
      </g>
      <rect
        x={14}
        y={24}
        width={92}
        height={72}
        rx={16}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={3}
        opacity={0.85}
      />
      <path
        d="M22 32 Q22 28 28 28 H48"
        stroke="#FFFFFF"
        strokeWidth={4}
        strokeLinecap="round"
        opacity={0.7}
      />
      <rect x={10} y={20} width={100} height={8} rx={4} fill="#5B6BD8" />
      <Gloss d="M14 22 H106 Q60 24 14 26Z" opacity={0.45} />
    </>
  );
}

export function Ferris() {
  const { ids, url } = useGradientIds(['rim', 'leg'] as const);
  const cabinColours = ['#FF7AA2', '#FFB547', '#4FC3F7', '#7ED67A', '#B79CFF', '#FF8A65'];
  const centre = { x: 60, y: 50 };
  const radius = 34;
  return (
    <>
      <defs>
        <Linear
          id={ids.rim}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#B79CFF'],
            [1, '#7A55E8'],
          ]}
        />
        <Linear
          id={ids.leg}
          stops={[
            [0, '#9AA7C7'],
            [1, '#5E6B8F'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={40} ry={6} />
      <path
        d="M60 50 L36 102 M60 50 L84 102"
        stroke={url.leg}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <rect x={28} y={98} width={64} height={6} rx={3} fill="#5E6B8F" />
      <g
        className="la la-spin"
        style={{ ...lv({ d: '16s', o: `${centre.x}px ${centre.y}px` }), transformBox: 'view-box' }}
      >
        <circle
          cx={centre.x}
          cy={centre.y}
          r={radius}
          fill="none"
          stroke={url.rim}
          strokeWidth={4.5}
        />
        <circle
          cx={centre.x}
          cy={centre.y}
          r={radius - 8}
          fill="none"
          stroke="#D9CCFF"
          strokeWidth={1.6}
        />
        {cabinColours.map((_, i) => {
          const a = (i / cabinColours.length) * Math.PI * 2;
          return (
            <path
              key={i}
              d={`M${centre.x} ${centre.y} L${polar(centre.x, centre.y, radius, a).join(' ')}`}
              stroke="#C9B8FF"
              strokeWidth={1.8}
            />
          );
        })}
        {cabinColours.map((colour, i) => {
          const a = (i / cabinColours.length) * Math.PI * 2 + Math.PI / 6;
          const [x, y] = polar(centre.x, centre.y, radius, a);
          return (
            <g key={colour} className="la la-spin-back" style={lv({ d: '16s', o: '50% 0%' })}>
              <path d={`M${x} ${y} V${y + 4}`} stroke="#5E6B8F" strokeWidth={1.4} />
              <rect x={x - 6.5} y={y + 4} width={13} height={11} rx={4} fill={colour} />
              <rect
                x={x - 4.5}
                y={y + 6}
                width={9}
                height={4}
                rx={1.5}
                fill="#FFFFFF"
                opacity={0.7}
              />
            </g>
          );
        })}
      </g>
      <circle cx={centre.x} cy={centre.y} r={6} fill={url.rim} />
      <circle cx={centre.x - 1.5} cy={centre.y - 1.5} r={2} fill="#FFFFFF" opacity={0.7} />
      <Twinkle x={18} y={22} r={4} fill="#FFE27A" delay={-0.4} />
      <Twinkle x={102} y={28} r={3.5} fill="#FFFFFF" delay={-1.6} />
    </>
  );
}

export function Museum() {
  const { ids, url } = useGradientIds(['stone', 'roof', 'banner', 'step'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.stone}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE3EE'],
          ]}
        />
        <Linear
          id={ids.roof}
          stops={[
            [0, '#F4EEFF'],
            [1, '#C9B8F5'],
          ]}
        />
        <Linear
          id={ids.banner}
          stops={[
            [0, '#FF8FB1'],
            [1, '#E0436F'],
          ]}
        />
        <Linear
          id={ids.step}
          stops={[
            [0, '#E9EEF6'],
            [1, '#C3CEDF'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={48} ry={6} />
      <rect x={59} y={8} width={2} height={18} rx={1} fill="#6B7280" />
      <path
        className="la la-wave"
        style={lv({ d: '1s', amp: '-10deg', o: '0% 50%' })}
        d="M61 9 L75 12 L61 16Z"
        fill="#FFB547"
      />
      <path d="M60 24 L104 46 H16Z" fill={url.roof} />
      <path d="M60 30 L92 44 H28Z" fill="#FFFFFF" opacity={0.6} />
      <circle cx={60} cy={39} r={3.4} fill="#B79CFF" />
      <rect x={14} y={46} width={92} height={7} rx={2} fill={url.stone} />
      {[24, 44, 70, 90].map((x) => (
        <g key={x}>
          <rect x={x - 5} y={53} width={10} height={36} fill={url.stone} />
          <path d={`M${x - 2} 55 V87 M${x + 2} 55 V87`} stroke="#C3CEDF" strokeWidth={1.2} />
          <rect x={x - 6.5} y={53} width={13} height={3} rx={1} fill="#EEF2F8" />
          <rect x={x - 6.5} y={86} width={13} height={3} rx={1} fill="#EEF2F8" />
        </g>
      ))}
      <rect x={50} y={60} width={20} height={29} rx={10} fill="#5E6FA8" opacity={0.35} />
      <g className="la la-rock" style={lv({ d: '3.4s', amp: '4deg', o: '50% 0%' })}>
        <path d="M51 54 H69 V80 L60 74 L51 80Z" fill={url.banner} />
        <path
          d="M60 59 L61.8 63 L66 63.4 L62.8 66 L63.8 70 L60 67.8 L56.2 70 L57.2 66 L54 63.4 L58.2 63Z"
          fill="#FFE27A"
        />
      </g>
      <rect x={10} y={89} width={100} height={6} rx={2} fill={url.step} />
      <rect x={6} y={95} width={108} height={6} rx={2} fill={url.step} />
      <Gloss d="M18 47 H102 Q60 49 18 51Z" opacity={0.7} />
      <Twinkle x={92} y={30} r={5} fill="#FFFFFF" delay={-1.2} />
    </>
  );
}

export function Concert() {
  const { ids, url } = useGradientIds(['beam', 'head', 'body', 'stage'] as const);
  const note = (x: number, colour: string, delay: number) => (
    <g className="la la-rise" style={lv({ d: '3.2s', delay: `${delay}s`, amp: '-34px', s: 1.15 })}>
      <path d={`M${x} 62 V48 L${x + 9} 45 V58`} stroke={colour} strokeWidth={2.2} fill="none" />
      <ellipse cx={x - 2.5} cy={62.5} rx={3.6} ry={2.8} fill={colour} />
      <ellipse cx={x + 6.5} cy={58.5} rx={3.6} ry={2.8} fill={colour} />
    </g>
  );
  return (
    <>
      <defs>
        <Linear
          id={ids.beam}
          stops={[
            [0, '#FFF3B0', 0.9],
            [1, '#FFE27A', 0],
          ]}
        />
        <Radial
          id={ids.head}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFFFFF'],
            [0.5, '#C9D2E3'],
            [1, '#7D8AA6'],
          ]}
        />
        <Linear
          id={ids.body}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#4B5563'],
            [0.5, '#9CA3AF'],
            [1, '#374151'],
          ]}
        />
        <Linear
          id={ids.stage}
          stops={[
            [0, '#B79CFF'],
            [1, '#7A55E8'],
          ]}
        />
      </defs>
      <path
        className="la la-rock"
        style={lv({ d: '4s', amp: '12deg', o: '50% 0%' })}
        d="M14 4 L22 4 L44 100 L4 100Z"
        fill={url.beam}
      />
      <path
        className="la la-rock"
        style={lv({ d: '4s', amp: '-12deg', delay: '-1s', o: '50% 0%' })}
        d="M98 4 L106 4 L116 100 L76 100Z"
        fill={url.beam}
      />
      <ellipse cx={60} cy={102} rx={50} ry={9} fill={url.stage} />
      <ellipse cx={60} cy={99} rx={40} ry={5} fill="#D9CCFF" opacity={0.6} />
      <path d="M60 98 V70" stroke="#374151" strokeWidth={3.4} strokeLinecap="round" />
      <path d="M50 99 H70" stroke="#374151" strokeWidth={4} strokeLinecap="round" />
      <g className="la la-rock" style={lv({ d: '2.6s', amp: '4deg', o: '50% 100%' })}>
        <rect x={55} y={46} width={10} height={26} rx={5} fill={url.body} />
        <circle cx={60} cy={38} r={12} fill={url.head} />
        <path d="M50 36 H70 M51 41 H69 M53 31 H67" stroke="#8A96B0" strokeWidth={1} opacity={0.7} />
        <circle cx={56} cy={33} r={3} fill="#FFFFFF" opacity={0.85} />
      </g>
      {note(24, '#FF6FA0', 0)}
      {note(86, '#4F8EF7', -1.1)}
      {note(36, '#FFB020', -2.2)}
    </>
  );
}

export function Spa() {
  const { ids, url } = useGradientIds(['water', 'stoneA', 'stoneB', 'stoneC', 'leaf'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.water}
          stops={[
            [0, '#A8E9E0'],
            [1, '#A8E9E0', 0],
          ]}
        />
        <Radial
          id={ids.stoneA}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#B6C0D9'],
            [1, '#5F6B8C'],
          ]}
        />
        <Radial
          id={ids.stoneB}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#D6DCEB'],
            [1, '#8592B3'],
          ]}
        />
        <Radial
          id={ids.stoneC}
          cx={0.4}
          cy={0.3}
          r={0.8}
          stops={[
            [0, '#EEF1F8'],
            [1, '#A8B3CC'],
          ]}
        />
        <Linear
          id={ids.leaf}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8BE5A0'],
            [1, '#2EA66A'],
          ]}
        />
      </defs>
      <ellipse cx={60} cy={96} rx={52} ry={12} fill={url.water} />
      {[0, 1, 2].map((i) => (
        <ellipse
          key={i}
          className="la la-ripple"
          style={lv({ d: '3.6s', delay: `${-i * 1.2}s`, s: 1.6 })}
          cx={60}
          cy={92}
          rx={30}
          ry={6}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.8}
        />
      ))}
      <ellipse cx={60} cy={86} rx={30} ry={11} fill={url.stoneA} />
      <ellipse cx={60} cy={70} rx={24} ry={9} fill={url.stoneB} />
      <ellipse cx={60} cy={56} rx={17} ry={7.5} fill={url.stoneC} />
      <Gloss d="M44 52 Q52 48 62 49 Q52 51 47 56Z" opacity={0.6} />
      <Gloss d="M40 66 Q50 62 62 63 Q50 65 43 70Z" opacity={0.4} />
      <g className="la la-rock" style={lv({ d: '4.2s', amp: '6deg', o: '20% 100%' })}>
        <path d="M60 50 Q66 34 84 30 Q80 46 60 50Z" fill={url.leaf} />
        <path
          d="M61 49 Q70 40 80 34"
          stroke="#FFFFFF"
          strokeWidth={1.2}
          opacity={0.6}
          fill="none"
        />
      </g>
      <g
        className="la la-rock"
        style={lv({ d: '4.8s', amp: '-5deg', delay: '-1s', o: '80% 100%' })}
      >
        <path d="M58 50 Q50 38 36 38 Q42 50 58 50Z" fill={url.leaf} opacity={0.85} />
      </g>
      <Steam xs={[38, 82]} y={44} height={18} />
      <Twinkle x={92} y={60} r={4} fill="#FFFFFF" delay={-0.8} />
    </>
  );
}

export function Sauna() {
  const { ids, url } = useGradientIds(['wall', 'roof', 'water', 'window', 'pine'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.wall}
          stops={[
            [0, '#E8A36A'],
            [1, '#B8662F'],
          ]}
        />
        <Linear
          id={ids.roof}
          stops={[
            [0, '#7A4A2A'],
            [1, '#4E2C17'],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#7CC3F0'],
            [1, '#7CC3F0', 0],
          ]}
        />
        <Radial
          id={ids.window}
          stops={[
            [0, '#FFF3B0'],
            [1, '#FFB020'],
          ]}
        />
        <Linear
          id={ids.pine}
          stops={[
            [0, '#5FD08A'],
            [1, '#1F8A57'],
          ]}
        />
      </defs>
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          className="la la-rise"
          style={lv({ d: '3s', delay: `${-i}s`, amp: '-20px', s: 1.7 })}
          cx={74}
          cy={22}
          r={4.5}
          fill="#FFFFFF"
          opacity={0.9}
        />
      ))}
      <path d="M100 82 L108 82 L104 50Z M98 72 L110 72 L104 44Z" fill={url.pine} />
      <rect x={103} y={80} width={2.4} height={6} fill="#6B4226" />
      <rect x={70} y={26} width={8} height={16} rx={1.5} fill="#6B7280" />
      <rect x={30} y={50} width={58} height={34} rx={3} fill={url.wall} />
      <path d="M30 58 H88 M30 66 H88 M30 74 H88" stroke="#9C5426" strokeWidth={1.4} opacity={0.6} />
      <path d="M22 54 L59 30 L96 54 Z" fill={url.roof} />
      <path d="M28 51 L59 32 L90 51 L86 53 L59 36 L32 53Z" fill="#FFFFFF" opacity={0.9} />
      <rect x={38} y={60} width={14} height={24} rx={2} fill="#6B3A1E" />
      <circle cx={49} cy={72} r={1.2} fill="#FFE27A" />
      <rect x={62} y={60} width={16} height={12} rx={2} fill="#6B3A1E" />
      <rect
        className="la la-glow"
        style={lv({ d: '2.2s', lo: 0.55 })}
        x={64}
        y={62}
        width={12}
        height={8}
        rx={1.5}
        fill={url.window}
      />
      <path d="M86 84 H112 V88 H86Z" fill="#9C6B43" />
      <path d="M92 84 V96 M106 84 V96" stroke="#6B4226" strokeWidth={2} />
      <MovingWater fill={url.water} y={92} crestY={104} />
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          className="la la-fall"
          style={lv({ d: '4s', delay: `${-i}s`, amp: '40px', turn: '0deg' })}
          cx={14 + i * 26}
          cy={20 + (i % 2) * 8}
          r={1.8}
          fill="#FFFFFF"
        />
      ))}
    </>
  );
}
