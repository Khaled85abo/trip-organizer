'use client';

import {
  ball,
  diag,
  Eyes,
  Gloss,
  GroundShadow,
  Live,
  lv,
  side,
  useGradientIds,
  usePaints,
} from '../paint';
import { Flame, Twinkle } from '../parts';

/**
 * More time together, alive: puzzle pieces that find each other, a name
 * badge, a waving hand, a birthday cake, a present that cannot keep still,
 * snapshots and an ice cube that is about to break.
 */

export function Puzzle() {
  const { defs, url } = usePaints({
    a: diag('#8FC3FF', '#3B86F7', '#1F5FD6'),
    b: diag('#FFD27A', '#FF9A3D', '#EA6E1E'),
    c: diag('#A8F0D4', '#33B98C', '#1B8463'),
    d: diag('#FFB3CC', '#F0507F', '#C2356A'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={42} ry={5} />
      <path
        d="M16 24 Q16 18 22 18 H34 Q30 6 40 6 Q50 6 46 18 H58 V34 Q70 30 70 40 Q70 50 58 46 V60 H46 Q50 48 40 48 Q30 48 34 60 H16Z"
        fill={url.a}
      />
      <path
        d="M16 61 H34 Q30 49 40 49 Q50 49 46 61 H58 V76 Q46 72 46 82 Q46 92 58 88 V102 H22 Q16 102 16 96Z"
        fill={url.c}
      />
      <path
        d="M59 61 H74 Q70 73 80 73 Q90 73 86 61 H101 V96 Q101 102 95 102 H59 V88 Q47 92 47 82 Q47 72 59 76Z"
        fill={url.d}
      />
      <Live move="bob" d="2.8s" amp="-5px">
        <Live move="rock" d="2.8s" amp="5deg" o="0% 100%">
          <g transform="translate(9 -7) rotate(8 80 40)">
            <path
              d="M59 18 H95 Q101 18 101 24 V60 H86 Q90 72 80 72 Q70 72 74 60 H59 V46 Q71 50 71 40 Q71 30 59 34Z"
              fill={url.b}
            />
            <Gloss d="M63 22 H92 Q96 22 97 26 H64Z" opacity={0.55} />
          </g>
        </Live>
      </Live>
      <Gloss d="M20 26 Q20 22 24 22 H34 L32 25 Q24 25 23 34 V52 H20Z" opacity={0.5} />
      <Gloss d="M20 66 H30 Q24 68 23 78 V92 H20Z" opacity={0.4} />
      <Twinkle x={106} y={74} r={4} delay={-0.7} />
      <Twinkle x={64} y={14} r={3.4} delay={-1.6} />
    </>
  );
}

export function Badge() {
  const { defs, url } = usePaints({
    strap: ['#8FC3FF', '#2F6FE8'],
    strapB: ['#5B9BF5', '#1F55C4'],
    card: diag('#FFFFFF', '#E9EFFA'),
    head: diag('#FF9FC0', '#F0507F'),
    face: ['#FFDCBC', '#F0B188'],
  });
  const clip = useGradientIds(['card'] as const);
  return (
    <>
      {defs}
      <clipPath id={clip.ids.card}>
        <rect x={27} y={40} width={66} height={64} rx={10} />
      </clipPath>
      <GroundShadow cy={110} rx={28} ry={4} />
      <Live move="rock" d="3.4s" amp="7deg" o="50% 0%">
        <path d="M34 0 L55 36 H65 L46 0Z" fill={url.strap} />
        <path d="M86 0 L65 36 H55 L74 0Z" fill={url.strapB} />
        <rect x={53} y={32} width={14} height={9} rx={2.5} fill="#94A3B8" />
        <rect x={27} y={40} width={66} height={64} rx={10} fill={url.card} />
        <path d="M27 60 V50 Q27 40 37 40 H83 Q93 40 93 50 V60Z" fill={url.head} />
        <rect x={51} y={44} width={18} height={4.5} rx={2.25} fill="#FFFFFF" opacity={0.95} />
        <circle cx={60} cy={67} r={12.5} fill="#DDE8FA" />
        <circle cx={60} cy={64} r={5.5} fill={url.face} />
        <path
          d="M50 76 Q51 70 60 70 Q69 70 70 76 Q66 79.5 60 79.5 Q54 79.5 50 76Z"
          fill="#5B8DEF"
        />
        <path d="M54 63 Q54 57 60 57 Q66 57 66 63 Q60 60 54 63Z" fill="#5B3A22" />
        <rect x={38} y={85} width={44} height={5.5} rx={2.75} fill="#3A4A7C" />
        <rect x={46} y={94} width={28} height={4} rx={2} fill="#B7C5E0" />
        <g clipPath={clip.url.card}>
          <Live move="shine" d="4s" amp="110px">
            <path d="M12 38 h9 l-12 68 h-9Z" fill="#FFFFFF" opacity={0.5} />
          </Live>
        </g>
      </Live>
      <Twinkle x={102} y={36} r={4.5} delay={-0.4} />
      <Twinkle x={16} y={70} r={3.6} delay={-1.5} />
    </>
  );
}

export function WavingHand() {
  const { defs, url } = usePaints({
    hand: diag('#FFE08A', '#FFC23D', '#F09A1E'),
    cuff: diag('#8FC3FF', '#3B7BEA'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={109} rx={26} ry={4} />
      <Live move="nod" d="2.6s" amp="16deg" o="55% 95%">
        <path
          d="M40 64 L27 40 Q24 33 30 30.5 Q36 28.5 39 34 L48 50 L41 24 Q40 17 46 15.5 Q53 14.5 55 21 L62 46 L62 18 Q62.5 11 69 11 Q75.5 11.5 75.5 18 L75 47 L82 28 Q85 22 91 24 Q96 27 94 33 L86 62 Q92 56 98 56 Q105 58 101 64 Q92 74 86 84 Q80 96 64 96 Q48 95 40 64Z"
          fill={url.hand}
        />
        <path
          d="M52 68 Q64 60 78 66 M56 78 Q64 72 74 74"
          stroke="#D97F12"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
          opacity={0.65}
        />
        <Gloss
          d="M44 22 Q46 18 49 19 L58 50 Q50 40 44 22Z M66 18 Q68 14 71 15 L70 46 Q66 34 66 18Z"
          opacity={0.5}
        />
        <path d="M46 88 Q64 100 84 86 L86 102 Q66 114 48 103Z" fill={url.cuff} />
      </Live>
      {[
        ['M16 34 Q10 46 15 58', 0],
        ['M8 28 Q0 46 7 64', -0.3],
        ['M104 26 Q110 34 110 44', -0.6],
      ].map(([d, delay]) => (
        <path
          key={String(d)}
          className="la la-glow"
          style={lv({ d: '1.3s', delay: `${delay}s`, lo: 0.1 })}
          d={String(d)}
          stroke="#FF8A3D"
          strokeWidth={3.6}
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </>
  );
}

export function Birthday() {
  const { defs, url } = usePaints({
    icing: ['#FFFFFF', '#FFE4EE'],
    cake: ['#FFB3CC', '#F0709A'],
    low: ['#C9A8FF', '#8A63E8'],
    plate: ['#FFFFFF', '#D5DEEC'],
  });
  const candle = (x: number, c: string, delay: number) => (
    <g>
      <rect x={x - 2.5} y={26} width={5} height={18} rx={2} fill={c} />
      <path d={`M${x - 2.5} 32 l5 -3 M${x - 2.5} 39 l5 -3`} stroke="#FFFFFF" strokeWidth={1.6} />
      <Flame x={x} y={25} size={0.42} delay={delay} />
    </g>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={48} ry={5} />
      <ellipse cx={60} cy={101} rx={50} ry={7.5} fill={url.plate} />
      <path d="M18 72 H102 V94 Q102 101 60 101 Q18 101 18 94Z" fill={url.low} />
      <path
        d="M18 72 A42 9 0 0 1 102 72 V78 Q98 86 92 79 Q86 90 80 80 Q74 92 67 81 Q60 92 53 81 Q46 92 40 80 Q34 90 28 79 Q22 86 18 78Z"
        fill={url.icing}
      />
      <path d="M32 47 H88 V70 Q88 76 60 76 Q32 76 32 70Z" fill={url.cake} />
      <path
        d="M32 47 A28 7 0 0 1 88 47 V52 Q84 60 79 53 Q74 64 68 54 Q61 65 54 54 Q48 64 42 53 Q36 60 32 52Z"
        fill={url.icing}
      />
      {[
        [40, 66, '#FFD04D'],
        [54, 69, '#6FE0D0'],
        [68, 69, '#FFD04D'],
        [80, 66, '#7CC0FF'],
        [28, 93, '#FFE27A'],
        [44, 96, '#FF9FC0'],
        [60, 97, '#FFE27A'],
        [76, 96, '#6FE0D0'],
        [92, 93, '#FFE27A'],
      ].map(([x, y, c]) => (
        <circle key={`${x}-${y}`} cx={Number(x)} cy={Number(y)} r={2.4} fill={String(c)} />
      ))}
      {candle(46, '#5B8DEF', 0)}
      {candle(60, '#4CC2A0', -0.35)}
      {candle(74, '#FF8A3D', -0.7)}
      {[
        [16, 26, '#FF6FA0', 0],
        [102, 22, '#4F8EF7', -1.2],
        [96, 50, '#FFB020', -2.2],
        [22, 56, '#7ED67A', -1.7],
      ].map(([x, y, c, delay]) => (
        <rect
          key={`${x}-${y}`}
          className="la la-fall"
          style={lv({ d: '3.2s', delay: `${delay}s`, amp: '40px', turn: '300deg' })}
          x={Number(x)}
          y={Number(y)}
          width={5.5}
          height={3.4}
          rx={1}
          fill={String(c)}
        />
      ))}
    </>
  );
}

export function Gift() {
  const { defs, url } = usePaints({
    box: diag('#A99BFF', '#6F5BE6', '#4631B4'),
    lid: diag('#C0B4FF', '#8370F0', '#5540C8'),
    ribbon: diag('#FFE27A', '#FFB52E', '#E88A14'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={40} ry={5} />
      <Live move="rock" d="0.9s" amp="2deg" o="50% 100%">
        <path d="M24 54 H96 V98 Q96 105 89 105 H31 Q24 105 24 98Z" fill={url.box} />
        <rect x={52} y={54} width={16} height={51} fill={url.ribbon} />
        <Gloss d="M28 58 H38 V98 Q32 100 28 96Z" opacity={0.25} />
      </Live>
      <Live move="hop" d="1.8s" amp="-9px">
        <Live move="rock" d="1.8s" amp="4deg" o="50% 100%">
          <rect x={18} y={38} width={84} height={19} rx={6} fill={url.lid} />
          <rect x={51} y={38} width={18} height={19} fill={url.ribbon} />
          <path
            d="M60 38 Q34 40 31 24 Q32 10 46 14 Q58 20 60 38Z M60 38 Q86 40 89 24 Q88 10 74 14 Q62 20 60 38Z"
            fill={url.ribbon}
          />
          <path
            d="M57 34 Q44 32 40 24 Q44 19 50 23 Q55 27 57 34Z M63 34 Q76 32 80 24 Q76 19 70 23 Q65 27 63 34Z"
            fill="#C96F0C"
            opacity={0.55}
          />
          <rect x={53} y={29} width={14} height={12} rx={5} fill="#FFC93D" />
          <Gloss d="M24 41 H48 V44 H22 Q22 41 24 41Z" opacity={0.6} />
        </Live>
      </Live>
      <Twinkle x={16} y={24} r={5} fill="#FFE27A" delay={-0.3} />
      <Twinkle x={104} y={20} r={4.5} delay={-1.1} />
      <Twinkle x={108} y={70} r={3.6} fill="#FFE27A" delay={-1.9} />
    </>
  );
}

/** A photo challenge: snapshots, the last one still coming up. */
export function Polaroids() {
  const { defs, url } = usePaints({
    paper: ['#FFFFFF', '#EEF2F9'],
    sky: ['#8FD0FF', '#FFE3B8'],
    pink: diag('#FFC0D4', '#B79BFF'),
    hill: diag('#8BE08A', '#3FA65A'),
    sun: ball('#FFF6C8', '#FFB547'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={42} ry={5} />
      <Live move="rock" d="4s" amp="3deg" o="50% 0%">
        <g transform="rotate(-15 40 56)">
          <rect
            x={14}
            y={22}
            width={50}
            height={60}
            rx={4}
            fill={url.paper}
            stroke="#D5DEEC"
            strokeWidth={1}
          />
          <rect x={19} y={27} width={40} height={40} rx={2} fill={url.pink} />
          <circle cx={33} cy={46} r={6.5} fill="#FFDCBC" />
          <circle cx={46} cy={47} r={6.5} fill="#C98A5E" />
          <path d="M22 67 Q23 54 33 54 Q41 54 42 62 Q43 55 48 55 Q55 56 56 67Z" fill="#5B45D6" />
          <path
            d="M30 47.5 q3 3 6 0 M43 48.5 q3 3 6 0"
            stroke="#5B3A22"
            strokeWidth={1.5}
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </Live>
      <Live move="rock" d="4s" amp="-3deg" delay="-1.5s" o="50% 0%">
        <g transform="rotate(11 78 62)">
          <rect
            x={52}
            y={32}
            width={54}
            height={66}
            rx={4}
            fill={url.paper}
            stroke="#D5DEEC"
            strokeWidth={1}
          />
          <rect x={57} y={37} width={44} height={44} rx={2} fill="#4A5478" />
          <Live move="appear" d="6s">
            <rect x={57} y={37} width={44} height={44} rx={2} fill={url.sky} />
            <circle cx={88} cy={50} r={6} fill={url.sun} />
            <path
              d="M57 74 Q68 54 80 68 Q90 60 101 72 V79 Q101 81 99 81 H59 Q57 81 57 79Z"
              fill={url.hill}
            />
          </Live>
          <Gloss d="M59 38 H76 L58 68 V40Z" opacity={0.25} />
          <path
            d="M79 94.5 C74 91 72.5 88.5 74.5 86.5 C76.5 85 78.3 86 79 87.5 C79.7 86 81.5 85 83.5 86.5 C85.5 88.5 84 91 79 94.5Z"
            fill="#F0507F"
          />
        </g>
      </Live>
      <Twinkle x={100} y={20} r={7} delay={-0.2} duration={3} />
      <Twinkle x={18} y={98} r={4} delay={-1.4} />
    </>
  );
}

/** An icebreaker, taken at its word. */
export function IceCube() {
  const { defs, url } = usePaints({
    front: diag('#F2FCFF', '#B8E6FA', '#74BFE8'),
    top: ['#FFFFFF', '#DDF5FF'],
    edge: diag('#9AD6F2', '#4F9ED6'),
    puddle: ['#A8E0F8', '#6FBCE8'],
    pick: ['#F1F5FB', '#8C9AB5'],
    wood: side('#D3A36F', '#8B5E3C'),
  });
  return (
    <>
      {defs}
      <ellipse cx={58} cy={103} rx={48} ry={8} fill={url.puddle} opacity={0.8} />
      <Live move="rock" d="2.4s" amp="3deg" o="50% 100%">
        <path d="M22 44 L38 28 H98 L84 44Z" fill={url.top} />
        <path d="M84 44 L98 28 V84 L84 101Z" fill={url.edge} />
        <rect x={20} y={42} width={66} height={60} rx={9} fill={url.front} />
        <Gloss d="M26 50 Q26 47 30 47 H50 Q34 52 31 74 Q26 74 26 66Z" opacity={0.95} />
        <Eyes x={53} y={68} gap={24} r={4} />
        <path d="M43 80 Q53 91 63 80 Q53 84 43 80Z" fill="#2B5FA8" />
        <circle cx={34} cy={77} r={4.4} fill="#FF9FC0" opacity={0.75} />
        <circle cx={72} cy={77} r={4.4} fill="#FF9FC0" opacity={0.75} />
        <path
          d="M62 42 L66 51 L60 56 L68 62 M66 51 L76 53"
          stroke="#3F8FCC"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Live>
      <Live move="nod" d="2.4s" amp="-20deg" o="100% 10%">
        <path d="M66 36 L102 8" stroke={url.wood} strokeWidth={6} strokeLinecap="round" />
        <path d="M54 24 Q66 24 76 42 L64 40 Q56 34 54 24Z" fill={url.pick} />
      </Live>
      {[
        [58, 30, 0],
        [72, 24, -0.8],
        [48, 34, -1.6],
      ].map(([x, y, delay]) => (
        <g
          key={x}
          className="la la-rise"
          style={lv({ d: '2.4s', delay: `${delay}s`, amp: '-20px' })}
        >
          <path d={`M${x} ${y} l4 -3 l3 4 l-4 4Z`} fill="#FFFFFF" />
        </g>
      ))}
    </>
  );
}
