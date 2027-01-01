'use client';

import { ball, diag, glow, Gloss, GroundShadow, Live, lv, usePaints } from '../paint';
import { Bird, Flame, MovingWater, SpeedLines, Twinkle, Wheel } from '../parts';

/**
 * More ways to get there, alive: a metro bursting out of its tunnel, a night
 * train under the moon, a cruise ship at sunset, a camper with a surfboard, a
 * scooter, a signpost at a rest stop, a suitcase that cannot wait, and a hot
 * air balloon.
 */

export function Metro() {
  const { defs, url } = usePaints({
    wall: ['#8C97C9', '#4E5A94'],
    dark: ['#2A3263', '#141A3D'],
    body: ['#FFFFFF', '#D5DEEC'],
    nose: diag('#FF8A7A', '#E8483B', '#BC2F27'),
    glass: diag('#33509E', '#152559'),
    lamp: glow('#FFE27A'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={46} ry={5} />
      <path d="M10 104 V58 A50 48 0 0 1 110 58 V104Z" fill={url.wall} />
      <path d="M20 104 V60 A40 39 0 0 1 100 60 V104Z" fill={url.dark} />
      <path d="M46 104 L56 74 M74 104 L64 74" stroke="#7683B8" strokeWidth={2.4} />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="la la-glow"
          style={lv({ d: '1.2s', delay: `${-i * 0.4}s`, lo: 0.15 })}
          d={`M${26 + i * 3} ${50 - i * 9} l5 3 M${94 - i * 3} ${50 - i * 9} l-5 3`}
          stroke="#FFE9A8"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}
      <Live move="pulse" d="2.6s" s={1.06} o="50% 60%">
        <rect x={32} y={36} width={56} height={62} rx={15} fill={url.body} />
        <path d="M32 74 H88 V84 Q88 98 74 98 H46 Q32 98 32 84Z" fill={url.nose} />
        <rect x={38} y={44} width={44} height={24} rx={7} fill={url.glass} />
        <path
          d="M42 47 h9 l-10 17 h-1 q-2 -1 -2 -4 v-9 q0 -4 4 -4Z"
          fill="#FFFFFF"
          opacity={0.28}
        />
        <rect x={48} y={38} width={24} height={5} rx={2.5} fill="#FFB547" />
        {[42, 78].map((x) => (
          <g key={x}>
            <circle cx={x} cy={83} r={12} fill={url.lamp} />
            <circle cx={x} cy={83} r={4.6} fill="#FFF3B8" />
          </g>
        ))}
        <rect x={52} y={86} width={16} height={5} rx={2.5} fill="#7E1D18" opacity={0.6} />
        <Gloss d="M44 38 H76 Q84 38 86 46 Q60 40 34 46 Q36 38 44 38Z" opacity={0.5} />
      </Live>
      <circle cx={60} cy={18} r={13} fill="#FFFFFF" />
      <circle cx={60} cy={18} r={10.5} fill="#2D6BE4" />
      <path
        d="M54.5 22.5 V14 L60 20 L65.5 14 V22.5"
        stroke="#FFFFFF"
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  );
}

export function NightTrain() {
  const { defs, url } = usePaints({
    sky: ['#1B2154', '#4A3F92', '#A273C4'],
    hill: ['#3B3A7E', '#25265C'],
    body: ['#5C7BEA', '#3450BF', '#22348A'],
    moon: ball('#FFFBE3', '#FFD968'),
    lit: ['#FFEFB0', '#FFC04D'],
  });
  return (
    <>
      {defs}
      <circle cx={60} cy={58} r={52} fill={url.sky} />
      <Live move="rock" d="7s" amp="5deg">
        <path d="M84 16 A15 15 0 1 0 98 40 A12 12 0 1 1 84 16Z" fill={url.moon} />
      </Live>
      <Twinkle x={32} y={26} r={4} fill="#FFF3C4" />
      <Twinkle x={56} y={16} r={2.8} delay={-1.1} />
      <Twinkle x={20} y={48} r={2.6} delay={-0.6} />
      <Twinkle x={64} y={38} r={2.2} delay={-1.7} />
      <path d="M9.5 70 Q26 50 44 62 T80 56 Q100 50 111 68 A52 52 0 0 1 12 78Z" fill={url.hill} />
      <path d="M17.5 88 A52 52 0 0 0 102.5 88Z" fill="#1A1C48" />
      <g stroke="#6B71B8" strokeWidth={2} strokeLinecap="round">
        <Live move="drift" d="0.9s" amp="-12px">
          <path d="M35 93 h5 M47 93 h5 M59 93 h5 M71 93 h5 M83 93 h5 M95 93 h4" />
        </Live>
      </g>
      <Live move="bob" d="0.7s" amp="-1px">
        <path
          d="M14 64 H88 Q104 64 108 80 Q109 86 103 86 H14 Q10 86 10 80 V68 Q10 64 14 64Z"
          fill={url.body}
        />
        <path d="M89 68 Q98 69 102 77 H89Z" fill="#CFE4FF" />
        {[18, 32, 46, 60, 74].map((x, i) => (
          <rect
            key={x}
            className="la la-glow"
            style={lv({ d: '5s', delay: `${-i * 1.3}s`, lo: 0.55 })}
            x={x}
            y={69}
            width={9}
            height={8}
            rx={2}
            fill={url.lit}
          />
        ))}
        <rect x={10} y={80} width={98} height={2.4} fill="#FFC04D" opacity={0.85} />
        <Gloss d="M16 65.5 H88 Q93 65.5 96 67.5 H14 Q14 65.5 16 65.5Z" opacity={0.45} />
      </Live>
      {[22, 36, 78, 92].map((x) => (
        <circle key={x} cx={x} cy={88} r={3.6} fill="#0F1130" stroke="#6B71B8" strokeWidth={1.4} />
      ))}
    </>
  );
}

export function Cruise() {
  const { defs, url } = usePaints({
    sun: ball('#FFF3B0', '#FFB547', '#FF7F4D'),
    hull: ['#FFFFFF', '#D7E2F1'],
    stripe: ['#2F6FE8', '#1D47AE'],
    deck: ['#FFFFFF', '#E1E9F5'],
    funnel: ['#FF8A7A', '#D93F33'],
    water: ['#5BA8EA', '#5BA8EA00'],
  });
  return (
    <>
      {defs}
      <circle cx={34} cy={40} r={20} fill={url.sun} opacity={0.92} />
      <Bird
        x={96}
        y={22}
        scale={0.75}
        motion={lv({ d: '8s', x0: '20px', x1: '-90px', y1: '-4px' })}
      />
      {[0, 1].map((i) => (
        <circle
          key={i}
          className="la la-rise"
          style={lv({ d: '3s', delay: `${-i * 1.5}s`, amp: '-14px', s: 1.7 })}
          cx={77}
          cy={20}
          r={4}
          fill="#FFFFFF"
        />
      ))}
      <Live move="bob" d="4s" amp="-2px">
        <Live move="rock" d="5.6s" amp="1.2deg" o="50% 90%">
          <path d="M70 26 H84 L82 42 H72Z" fill={url.funnel} />
          <rect x={70} y={29} width={13.5} height={4} fill="#FFFFFF" opacity={0.9} />
          <rect x={42} y={40} width={50} height={11} rx={4} fill={url.deck} />
          <rect x={32} y={50} width={66} height={12} rx={4} fill={url.deck} />
          <rect x={24} y={61} width={80} height={12} rx={3} fill={url.deck} />
          {[47, 56, 65, 74, 83].map((x) => (
            <rect key={x} x={x} y={43.5} width={5.5} height={4} rx={1.2} fill="#5B8DEF" />
          ))}
          {[38, 47, 56, 65, 74, 83].map((x) => (
            <rect key={x} x={x} y={54} width={6} height={4} rx={1.2} fill="#5B8DEF" />
          ))}
          <path
            d="M34 62 h9 M50 62 h9 M66 62 h9 M82 62 h9"
            stroke="#FF9A3D"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <path d="M8 70 H112 Q108 90 96 96 H28 Q14 90 8 70Z" fill={url.hull} />
          <path d="M11 78 H109.5 Q107.5 84 104 88 H17 Q13 84 11 78Z" fill={url.stripe} />
          {[30, 42, 54, 66, 78, 90].map((x) => (
            <circle key={x} cx={x} cy={83} r={2.2} fill="#CFE4FF" />
          ))}
          <Gloss d="M14 71.5 H106 L105 74 H15Z" opacity={0.9} />
        </Live>
      </Live>
      <MovingWater fill={url.water} y={92} crestY={101} />
    </>
  );
}

export function Campervan() {
  const { defs, url } = usePaints({
    top: ['#FFFFFF', '#E6ECF5'],
    body: ['#6FDCCB', '#2DB3A4', '#1B8A80'],
    glass: diag('#DDF1FF', '#7DB4EC'),
    board: diag('#FFD27A', '#FF8A3D'),
    curtain: ['#FFB3CC', '#F0507F'],
  });
  return (
    <>
      {defs}
      <GroundShadow cy={101} rx={48} ry={6} />
      <SpeedLines x={1} ys={[56, 68, 80]} />
      <Live move="bob" d="0.55s" amp="-1.4px">
        <path d="M22 24 Q60 14 100 24 Q60 32 22 24Z" fill={url.board} />
        <path d="M30 24 H92" stroke="#FFFFFF" strokeWidth={1.6} opacity={0.8} />
        <path d="M38 26 V34 M82 26 V34" stroke="#475569" strokeWidth={2.4} />
        <path d="M24 32 H88 Q100 32 104 48 L108 62 H14 V44 Q14 32 24 32Z" fill={url.top} />
        <path
          d="M14 60 H108 Q112 62 112 70 V84 Q112 90 106 90 H18 Q12 90 12 84 V64 Q12 60 14 60Z"
          fill={url.body}
        />
        <rect x={20} y={39} width={22} height={18} rx={4} fill={url.glass} />
        <rect x={47} y={39} width={22} height={18} rx={4} fill={url.glass} />
        <path d="M75 39 H88 Q95 39 98 48 L100 57 H75Z" fill={url.glass} />
        <path d="M20 41 q8 3 6 14 h-6Z M42 41 q-8 3 -6 14 h6Z" fill={url.curtain} opacity={0.9} />
        <path d="M50 41 h6 l-6 13Z M79 41 h5 l-5 12Z" fill="#FFFFFF" opacity={0.6} />
        <path d="M12 72 H112" stroke="#FFFFFF" strokeWidth={3} opacity={0.9} />
        <circle cx={106} cy={78} r={4} fill="#FFE27A" />
        <circle cx={58} cy={80} r={5} fill="#FFFFFF" />
        <path
          d="M58 76.5 l1.2 2.3 l2.5 0.3 l-1.9 1.7 l0.5 2.5 l-2.3 -1.2 l-2.3 1.2 l0.5 -2.5 l-1.9 -1.7 l2.5 -0.3Z"
          fill="#FF8A3D"
        />
        <Gloss d="M26 34 H86 Q92 34 95 38 H18 Q20 34 26 34Z" opacity={0.8} />
      </Live>
      <Wheel cx={32} cy={90} r={10.5} />
      <Wheel cx={90} cy={90} r={10.5} />
    </>
  );
}

export function Scooter() {
  const { defs, url } = usePaints({
    deck: ['#4B5A7D', '#26304D'],
    stem: diag('#8BE3FF', '#2F9BE8'),
    bag: diag('#FFC27A', '#FF8A3D', '#E0661A'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={103} rx={44} ry={5} />
      <SpeedLines x={6} ys={[52, 64, 76]} />
      <Live move="rock" d="2.4s" amp="2.5deg" o="50% 100%">
        <path d="M82 26 L92 88" stroke={url.stem} strokeWidth={6.5} strokeLinecap="round" />
        <path d="M70 26 H92" stroke="#26304D" strokeWidth={5} strokeLinecap="round" />
        <path d="M68 26 H76" stroke="#FF7A5A" strokeWidth={6} strokeLinecap="round" />
        <path d="M84 42 h-14 q-3 0 -3 4 l1 12 q0 4 4 4 h11Z" fill={url.bag} />
        <path d="M68 50 h15" stroke="#FFFFFF" strokeWidth={1.6} opacity={0.6} />
        <circle
          className="la la-glow"
          style={lv({ d: '1.6s', lo: 0.3 })}
          cx={92}
          cy={35}
          r={3.6}
          fill="#FFE27A"
        />
        <path
          d="M30 86 H74 Q84 86 88 76"
          stroke={url.deck}
          strokeWidth={8}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M34 83.5 H72"
          stroke="#FFFFFF"
          strokeWidth={1.6}
          strokeLinecap="round"
          opacity={0.45}
        />
        <path
          d="M22 80 Q26 74 34 78"
          stroke="#FF7A5A"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <Wheel cx={26} cy={93} r={9} />
      <Wheel cx={94} cy={93} r={9} />
    </>
  );
}

/** A rest stop: a signpost with a coffee to go. */
export function Signpost() {
  const { defs, url } = usePaints({
    post: diag('#D3A36F', '#8B5E3C'),
    one: diag('#7CC0FF', '#3B86F7', '#1F5FD6'),
    two: diag('#FFD27A', '#FF9A3D', '#EA6E1E'),
    grass: ['#9BE69A', '#46AE63'],
    cup: diag('#FFFFFF', '#DCE5F0'),
  });
  return (
    <>
      {defs}
      <ellipse cx={60} cy={100} rx={48} ry={11} fill={url.grass} />
      <rect x={50} y={14} width={8} height={88} rx={3} fill={url.post} />
      <Live move="nod" d="5s" amp="4deg" o="16% 50%">
        <path d="M42 22 H92 L104 32.5 L92 43 H42 Q39 43 39 40 V25 Q39 22 42 22Z" fill={url.one} />
        <path
          d="M50 32.5 H82 M76 27.5 L82 32.5 L76 37.5"
          stroke="#FFFFFF"
          strokeWidth={3.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Live>
      <Live move="nod" d="5s" amp="-4deg" delay="-1.6s" o="84% 50%">
        <path d="M68 49 H26 L15 59 L26 69 H68 Q71 69 71 66 V52 Q71 49 68 49Z" fill={url.two} />
        <rect x={33} y={54} width={9} height={8} rx={2} fill="#FFFFFF" />
        <path
          d="M42 56 q4 0 4 2.5 t-4 2.5 M31 65 h13"
          stroke="#FFFFFF"
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M52 59 h10" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />
      </Live>
      <g>
        {[0, 1].map((i) => (
          <path
            key={i}
            className="la la-rise"
            style={lv({ d: '2.6s', delay: `${-i * 1.3}s`, amp: '-12px' })}
            d={`M${84 + i * 7} 70 q-3 -4 0 -7 q3 -3 0 -7`}
            stroke="#FFFFFF"
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
          />
        ))}
        <path d="M76 76 H100 L96.5 101 Q96 103 94 103 H82 Q80 103 79.5 101Z" fill={url.cup} />
        <path d="M77.3 85 H98.8 L97.5 94 H78.5Z" fill="#B97A4B" />
        <rect x={74} y={71} width={28} height={6} rx={3} fill="#5B3A22" />
      </g>
      <Twinkle x={24} y={24} r={4} delay={-0.7} />
    </>
  );
}

export function Suitcase() {
  const { defs, url } = usePaints({
    shell: diag('#A99BFF', '#6F5BE6', '#4A36B8'),
    handle: ['#CBD5E1', '#64748B'],
    tag: diag('#FFD27A', '#FF8A3D'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={36} ry={5} />
      <Live move="hop" d="2.8s" amp="-9px">
        <Live move="rock" d="2.8s" amp="3deg" o="50% 100%">
          <path
            d="M46 34 V14 Q46 10 50 10 H70 Q74 10 74 14 V34"
            stroke={url.handle}
            strokeWidth={5}
            fill="none"
          />
          <rect x={26} y={32} width={68} height={66} rx={13} fill={url.shell} />
          {[42, 54, 66, 78].map((x) => (
            <path
              key={x}
              d={`M${x} 40 V90`}
              stroke="#3A2A96"
              strokeWidth={2.4}
              strokeLinecap="round"
              opacity={0.4}
            />
          ))}
          <Gloss d="M34 38 Q40 35 58 35 Q42 40 36 60 Q31 70 31 50 Q31 40 34 38Z" opacity={0.5} />
          <circle cx={78} cy={80} r={8.5} fill="#FFFFFF" />
          <path d="M72 81 l12 -4 l-3 5 l-4 1 l-1 3 l-1.5 -2.5Z" fill="#3B86F7" />
          <rect
            x={32}
            y={72}
            width={17}
            height={12}
            rx={3}
            fill="#FF7FA8"
            transform="rotate(-10 40 78)"
          />
          <path
            d="M37 79 l3 -3 l3 3"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            transform="rotate(-10 40 78)"
          />
          <circle cx={36} cy={101} r={5} fill="#26304D" />
          <circle cx={84} cy={101} r={5} fill="#26304D" />
          <Live move="rock" d="1.7s" amp="16deg" o="20% 0%">
            <path d="M73 30 L80 38" stroke="#64748B" strokeWidth={1.6} />
            <path d="M78 36 l8 -2 l6 14 q1 3 -2 4 l-5 1.5 q-3 1 -4 -2Z" fill={url.tag} />
            <circle cx={82.5} cy={39.5} r={1.6} fill="#FFFFFF" />
          </Live>
        </Live>
      </Live>
      <Twinkle x={16} y={40} r={4} delay={-0.5} />
      <Twinkle x={106} y={60} r={3.4} delay={-1.5} />
    </>
  );
}

export function Balloon() {
  const { defs, url } = usePaints({
    red: diag('#FF9E8E', '#F0503F', '#C2352A'),
    gold: diag('#FFF0A8', '#FFC23D', '#EE9414'),
    basket: ['#D3A36F', '#8B5E3C'],
    cloud: ['#FFFFFF', '#DCEBFB'],
  });
  const cloud = (x: number, y: number, s: number, delay: string, x0: string, x1: string) => (
    <Live move="cross" d="11s" delay={delay} x0={x0} x1={x1}>
      <path
        transform={`translate(${x} ${y}) scale(${s})`}
        d="M0 14 a8 8 0 0 1 2 -15.5 a12 12 0 0 1 22 -3 a9 9 0 0 1 4 18.5Z"
        fill={url.cloud}
      />
    </Live>
  );
  return (
    <>
      {defs}
      {cloud(82, 26, 0.9, '-2s', '6px', '-44px')}
      <Live move="bob" d="4.6s" amp="-7px">
        <Live move="rock" d="6s" amp="2.5deg" o="50% 0%">
          <path
            d="M60 8 C36 8 24 25 24 42 C24 58 40 68 48 80 H72 C80 68 96 58 96 42 C96 25 84 8 60 8Z"
            fill={url.red}
          />
          <path
            d="M60 8 C48 8 40 25 40 42 C40 58 50 68 54 80 H66 C70 68 80 58 80 42 C80 25 72 8 60 8Z"
            fill={url.gold}
          />
          <path
            d="M60 8 C55 8 53 25 53 42 C53 58 57 68 58.5 80 H61.5 C63 68 67 58 67 42 C67 25 65 8 60 8Z"
            fill={url.red}
          />
          <path
            d="M26 50 Q60 64 94 50"
            stroke="#FFFFFF"
            strokeWidth={4}
            fill="none"
            opacity={0.9}
          />
          <Gloss d="M36 20 Q44 11 54 11 Q40 20 33 42 Q28 32 36 20Z" opacity={0.55} />
          <path d="M49 80 L52 94 M71 80 L68 94" stroke="#8B5E3C" strokeWidth={1.8} />
          <Flame x={60} y={91} size={0.36} />
          <path
            d="M49 93 H71 L69 106 Q68.5 109 65.5 109 H54.5 Q51.5 109 51 106Z"
            fill={url.basket}
          />
          <path d="M50 98 H70 M51 103 H69" stroke="#6E4527" strokeWidth={1.4} opacity={0.55} />
          <rect x={47} y={91} width={26} height={4} rx={2} fill="#6E4527" />
        </Live>
      </Live>
      {cloud(10, 86, 0.8, '-7s', '44px', '-2px')}
    </>
  );
}
