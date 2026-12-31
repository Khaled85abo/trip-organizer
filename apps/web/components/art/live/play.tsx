'use client';

import { ball, diag, Eyes, glow, Gloss, GroundShadow, Live, lv, side, usePaints } from '../paint';
import { MovingWater, SpeedLines, Steam, Twinkle } from '../parts';

/**
 * More fun, alive: a key that turns, a chef's pan, a karaoke star, a quiz
 * buzzer, dice, an arcade, mini golf with a windmill, a go-kart, a water
 * slide, a treasure chest, a rabbit in a hat, a potter's wheel and a disco
 * ball.
 */

/** An escape room: a padlock and the key that turns in it. */
export function Key() {
  const { defs, url } = usePaints({
    lock: diag('#A99BFF', '#6F5BE6', '#4631B4'),
    shackle: side('#F1F5FB', '#94A3B8'),
    key: diag('#FFF0A8', '#F6C343', '#C98A12'),
    light: glow('#FFE27A'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={107} rx={38} ry={5} />
      <Live move="nod" d="4s" amp="-14deg" o="100% 100%">
        <path
          d="M34 56 V38 Q34 16 54 16 Q74 16 74 38 V56"
          stroke={url.shackle}
          strokeWidth={9}
          fill="none"
        />
      </Live>
      <rect x={22} y={50} width={64} height={52} rx={13} fill={url.lock} />
      <Gloss d="M34 54 H74 Q80 54 81 60 Q54 54 27 62 Q27 54 34 54Z" opacity={0.45} />
      <circle
        className="la la-pulse"
        style={lv({ d: '2s', s: 1.3 })}
        cx={54}
        cy={75}
        r={17}
        fill={url.light}
      />
      <path d="M54 66 a7 7 0 0 1 4 12.5 l2 10 h-12 l2 -10 a7 7 0 0 1 4 -12.5Z" fill="#1F1650" />
      <Live move="rock" d="2.6s" amp="13deg" o="20% 50%">
        <circle cx={96} cy={52} r={14} stroke={url.key} strokeWidth={7} fill="none" />
        <path
          d="M87 63 L66 86 M74 78 l7 7 M80 71 l5 5"
          stroke={url.key}
          strokeWidth={7}
          strokeLinecap="round"
        />
        <path
          d="M88 45 Q92 41 97 41"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
          opacity={0.8}
        />
      </Live>
      <path
        d="M97 14 q0 -6 6 -6 q6 0 6 5.5 q0 4 -6 6 v3"
        stroke="#FF8A3D"
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
      />
      <circle
        className="la la-hop"
        style={lv({ d: '2s', amp: '-3px' })}
        cx={103}
        cy={29}
        r={2.6}
        fill="#FF8A3D"
      />
      <Twinkle x={18} y={32} r={4} delay={-0.8} />
    </>
  );
}

/** A cooking class: what is in the pan flies, and lands in it again. */
export function ChefHat() {
  const { defs, url } = usePaints({
    hat: diag('#FFFFFF', '#F2F5FA', '#CFD9E8'),
    pan: ['#5B6784', '#2B3350'],
    handle: side('#8B5E3C', '#5B3A22'),
    red: ball('#FFA08E', '#DE3A2E'),
    green: diag('#8BE08A', '#2E9E4F'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={107} rx={44} ry={5} />
      <Live move="bob" d="3.2s" amp="-2.5px">
        <path
          d="M24 50 Q8 48 10 32 Q13 18 28 20 Q34 6 50 9 Q66 8 70 21 Q86 20 87 34 Q88 48 73 50 L71 66 H27Z"
          fill={url.hat}
        />
        <path d="M27 58 Q49 64 72 58 L71 68 Q49 74 26 68Z" fill="#FFFFFF" />
        <path
          d="M36 34 V54 M49 30 V56 M62 34 V54"
          stroke="#C3CFE0"
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Gloss d="M18 32 Q20 24 30 24 Q22 30 22 42 Q16 40 18 32Z" opacity={0.95} />
      </Live>
      <Live move="flip" d="2.8s" amp="-30px" turn="360deg">
        <circle cx={48} cy={83} r={7} fill={url.red} />
        <path
          d="M48 77 l-3 -3 M48 77 l3 -3"
          stroke="#3FA65A"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </Live>
      <Live move="flip" d="2.8s" amp="-22px" turn="-360deg" delay="-0.16s">
        <path d="M60 86 q2 -12 14 -10 q0 11 -14 10Z" fill={url.green} />
      </Live>
      <Live move="flip" d="2.8s" amp="-26px" turn="360deg" delay="-0.3s">
        <rect x={32} y={79} width={9} height={9} rx={2} fill="#FFD04D" />
      </Live>
      <path d="M22 86 H82 Q81 103 66 103 H38 Q23 103 22 86Z" fill={url.pan} />
      <rect x={19} y={83} width={66} height={6} rx={3} fill="#76829F" />
      <path d="M84 87 L112 78" stroke={url.handle} strokeWidth={7} strokeLinecap="round" />
      <Gloss d="M26 90 Q28 99 40 101 Q34 101 28 98 Q24 94 26 90Z" opacity={0.4} />
      <Steam xs={[96]} y={66} />
    </>
  );
}

export function Karaoke() {
  const { defs, url } = usePaints({
    head: ball('#FFFFFF', '#C9D3E6', '#7E8BAA'),
    body: diag('#FF9FC0', '#F0507F', '#A82A58'),
    star: diag('#FFF0A8', '#FFC23D', '#EE9414'),
  });
  const note = (x: number, y: number, c: string, delay: string) => (
    <g className="la la-rise" style={lv({ d: '3s', delay, amp: '-24px', s: 1.15 })}>
      <path
        d={`M${x} ${y} v-14 l10 -3 v13`}
        stroke={c}
        strokeWidth={2.8}
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx={x - 2.5} cy={y} r={3.4} fill={c} />
      <circle cx={x + 7.5} cy={y - 4} r={3.4} fill={c} />
    </g>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={32} ry={4.5} />
      <Live move="spin" d="14s">
        <path
          d="M60 10 L70 42 L104 40 L77 60 L90 92 L60 73 L30 92 L43 60 L16 40 L50 42Z"
          fill={url.star}
          opacity={0.9}
        />
      </Live>
      <Live move="rock" d="1.8s" amp="7deg" o="40% 90%">
        <g transform="rotate(28 60 60)">
          <path d="M51 52 H69 L65 104 Q60 109 55 104Z" fill={url.body} />
          <rect x={48} y={46} width={24} height={9} rx={4} fill="#3A3178" />
          <circle cx={60} cy={32} r={18} fill={url.head} />
          <path
            d="M46 24 Q60 30 74 24 M43 33 Q60 40 77 33 M46 42 Q60 47 74 42 M52 16 Q48 32 53 48 M68 16 Q72 32 67 48 M60 14 V50"
            stroke="#6B7899"
            strokeWidth={1.3}
            fill="none"
            opacity={0.7}
          />
          <rect x={57} y={66} width={6} height={10} rx={3} fill="#FFFFFF" opacity={0.9} />
          <Gloss d="M49 24 Q54 17 62 17 Q54 23 51 33 Q46 31 49 24Z" opacity={0.85} />
        </g>
      </Live>
      {note(16, 62, '#5B8DEF', '0s')}
      {note(96, 74, '#7A55E8', '-1.5s')}
      <Twinkle x={100} y={20} r={4.5} delay={-0.4} />
    </>
  );
}

/** A quiz: a buzzer that is pressed, and question marks that come of it. */
export function Quiz() {
  const { defs, url } = usePaints({
    base: diag('#8B7CF5', '#5B45D6', '#38289A'),
    red: ball('#FFB3A6', '#F0453A', '#B0231B'),
    rim: ['#FFFFFF', '#D5DEEC'],
    bubble: diag('#FFFFFF', '#E6EEFB'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={46} ry={5} />
      {[0, 1, 2].map((i) => (
        <ellipse
          key={i}
          className="la la-ripple"
          style={lv({ d: '2.4s', delay: `${-i * 0.8}s`, s: 1.3 })}
          cx={60}
          cy={76}
          rx={42}
          ry={20}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={2.4}
        />
      ))}
      <path d="M16 84 H104 V94 Q104 106 60 106 Q16 106 16 94Z" fill={url.base} />
      <ellipse cx={60} cy={84} rx={44} ry={13} fill="#A79BFF" />
      <ellipse cx={60} cy={82} rx={34} ry={9.5} fill={url.rim} />
      <Live move="hop" d="2.4s" amp="4px">
        <path d="M31 80 Q31 54 60 54 Q89 54 89 80 Q89 88 60 88 Q31 88 31 80Z" fill={url.red} />
        <Gloss d="M38 70 Q42 59 58 58 Q46 63 43 74 Q37 75 38 70Z" opacity={0.7} />
      </Live>
      <Live move="rock" d="2.8s" amp="7deg" o="60% 100%">
        <path
          d="M34 8 H60 Q70 8 70 18 V30 Q70 40 60 40 H55 L49 49 L46 40 H34 Q24 40 24 30 V18 Q24 8 34 8Z"
          fill={url.bubble}
        />
        <path
          d="M41 20 q0 -6 6.5 -6 q6.5 0 6.5 5.5 q0 4 -6.5 6 v2.5"
          stroke="#7A55E8"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
        <circle cx={47.5} cy={33.5} r={2.4} fill="#7A55E8" />
      </Live>
      <Live move="rock" d="2.8s" amp="-8deg" delay="-1s" o="30% 100%">
        <circle cx={91} cy={34} r={14} fill="#FFD04D" />
        <path d="M84 47 L81 54 L92 48Z" fill="#FFD04D" />
        <path d="M91 26 V35" stroke="#FFFFFF" strokeWidth={4.4} strokeLinecap="round" />
        <circle cx={91} cy={41} r={2.5} fill="#FFFFFF" />
      </Live>
    </>
  );
}

export function Dice() {
  const { defs, url } = usePaints({
    top: ['#FFFFFF', '#F2F5FB'],
    left: ['#E3EAF6', '#C5D2E8'],
    right: ['#CBD8EC', '#A3B5D3'],
    redTop: ['#FF9A8A', '#F56A58'],
    redLeft: ['#EE5343', '#CC3427'],
    redRight: ['#D8402F', '#A8261A'],
    pawn: ball('#A8F0D4', '#33B98C', '#1B7F60'),
  });
  const cube = (paint: [string, string, string], pips: string) => (
    <>
      <path
        d="M0 -22 L22 -11 L0 0 L-22 -11Z"
        fill={paint[0]}
        stroke={paint[0]}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <path
        d="M-22 -8 L-2 2 V25 L-22 15Z"
        fill={paint[1]}
        stroke={paint[1]}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <path
        d="M22 -8 L2 2 V25 L22 15Z"
        fill={paint[2]}
        stroke={paint[2]}
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <ellipse cx={0} cy={-11} rx={4} ry={2.4} fill={pips} />
      {[
        [-16, -1],
        [-7, 15],
        [-11.5, 7],
      ].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx={2.3} ry={3} fill={pips} />
      ))}
      {[
        [7, 5],
        [17, 0],
        [7, 17],
        [17, 12],
      ].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={2.3} ry={3} fill={pips} />
      ))}
    </>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={102} rx={46} ry={6} />
      <Live move="flip" d="3.4s" amp="-20px" turn="360deg">
        <g transform="translate(78 48)">
          {cube([url.redTop, url.redLeft, url.redRight], '#FFFFFF')}
        </g>
      </Live>
      <Live move="flip" d="3.4s" amp="-28px" turn="-360deg" delay="-0.22s">
        <g transform="translate(40 72) scale(1.12)">
          {cube([url.top, url.left, url.right], '#26304D')}
        </g>
      </Live>
      <Live move="hop" d="3.4s" amp="-6px" delay="-1.4s">
        <path
          d="M86 100 Q86 94 91 91 L93 80 H101 L103 91 Q108 94 108 100 Q97 105 86 100Z"
          fill={url.pawn}
        />
        <circle cx={97} cy={75} r={8.5} fill={url.pawn} />
        <Gloss d="M91.5 74 Q92 68 97 68 Q94 71 93.5 77Z" opacity={0.7} />
      </Live>
      <Twinkle x={20} y={30} r={4.5} delay={-0.5} />
      <Twinkle x={108} y={26} r={3.4} delay={-1.6} />
    </>
  );
}

export function Arcade() {
  const { defs, url } = usePaints({
    body: diag('#8B7CF5', '#5B45D6', '#38289A'),
    screen: ['#1C1748', '#322A74'],
    top: ['#FFD27A', '#FF8A3D'],
    panel: ['#FF9FC0', '#E0588A'],
    knob: ball('#FFB3A6', '#F0453A', '#B0231B'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={110} rx={34} ry={4.5} />
      <path
        d="M30 14 Q30 8 36 8 H84 Q90 8 90 14 V66 L96 82 V104 Q96 108 92 108 H28 Q24 108 24 104 V82 L30 66Z"
        fill={url.body}
      />
      <rect x={35} y={12} width={50} height={12} rx={4} fill={url.top} />
      {[41, 50.5, 60, 69.5, 79].map((x, i) => (
        <circle
          key={x}
          className="la la-glow"
          style={lv({ d: '1.2s', delay: `${-i * 0.24}s`, lo: 0.25 })}
          cx={x}
          cy={18}
          r={2.4}
          fill="#FFFFFF"
        />
      ))}
      <rect x={36} y={29} width={48} height={35} rx={5} fill={url.screen} />
      <Live move="cross" d="3.2s" x0="16px" x1="-20px">
        <path d="M66 40 a5.5 5.5 0 0 1 11 0 v8 l-2.7 -2 l-2.8 2 l-2.8 -2 l-2.7 2Z" fill="#7CE0FF" />
        <circle cx={69.5} cy={40.5} r={1.2} fill="#1C1748" />
        <circle cx={74} cy={40.5} r={1.2} fill="#1C1748" />
      </Live>
      <g>
        <path
          className="la la-flap"
          style={lv({ d: '0.5s', s: 0.7 })}
          d="M53 45 L44 39 A7.5 7.5 0 1 0 44 51Z"
          fill="#FFD04D"
        />
        {[56, 63].map((x, i) => (
          <circle
            key={x}
            className="la la-glow"
            style={lv({ d: '1s', delay: `${-i * 0.5}s`, lo: 0.1 })}
            cx={x}
            cy={45}
            r={1.7}
            fill="#FFF6D6"
          />
        ))}
      </g>
      <path
        d="M41 57 H79"
        stroke="#FF7FA8"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeDasharray="7 5"
      />
      <Gloss d="M40 31 H54 L42 60 H38 V34 Q38 31 40 31Z" opacity={0.2} />
      <path d="M29 69 H91 L97 85 H23Z" fill={url.panel} />
      <Live move="rock" d="1.3s" amp="16deg" o="50% 100%">
        <path d="M42 78 L42 65" stroke="#26304D" strokeWidth={3.4} strokeLinecap="round" />
        <circle cx={42} cy={62} r={6} fill={url.knob} />
      </Live>
      {[
        [64, 78, '#FFD04D', 0],
        [74, 74, '#7CE0FF', -0.4],
        [82, 79, '#8BE3A6', -0.8],
      ].map(([x, y, c, delay]) => (
        <ellipse
          key={x}
          className="la la-hop"
          style={lv({ d: '1.6s', delay: `${delay}s`, amp: '1.6px' })}
          cx={Number(x)}
          cy={Number(y)}
          rx={4}
          ry={3}
          fill={String(c)}
        />
      ))}
      <rect x={50} y={90} width={20} height={13} rx={2.5} fill="#26304D" />
      <path d="M56 96.5 h8" stroke="#FFD04D" strokeWidth={2} strokeLinecap="round" />
    </>
  );
}

export function MiniGolf() {
  const { defs, url } = usePaints({
    green: ['#9BE69A', '#3FA65A'],
    house: diag('#FF9A7E', '#E0543F', '#B0382A'),
    roof: ['#6B7FD8', '#3F4FA8'],
    sail: ['#FFFFFF', '#E3EAF6'],
    ball: ball('#FFFFFF', '#F1F5F9', '#B9C7DA'),
  });
  return (
    <>
      {defs}
      <path
        d="M8 92 Q8 84 18 84 H102 Q112 84 112 92 V98 Q112 106 102 106 H18 Q8 106 8 98Z"
        fill="#8B5E3C"
      />
      <path
        d="M12 91 Q12 84 20 84 H100 Q108 84 108 91 V95 Q108 101 100 101 H20 Q12 101 12 95Z"
        fill={url.green}
      />
      <path d="M52 88 L58 40 H90 L96 88Z" fill={url.house} />
      <path d="M66 88 V78 a8 8 0 0 1 16 0 V88Z" fill="#38210F" />
      <path d="M54 42 Q74 12 94 42Z" fill={url.roof} />
      <rect x={69} y={62} width={10} height={8} rx={2} fill="#FFF0A8" />
      <Gloss d="M61 43 H67 L62 86 H56Z" opacity={0.3} />
      <Live move="spin" d="6s">
        {[0, 90, 180, 270].map((a) => (
          <g key={a} transform={`rotate(${a + 20} 74 42)`}>
            <path d="M74 42 V8" stroke="#8B5E3C" strokeWidth={2.6} />
            <path d="M75 36 V9 H85 V36Z" fill={url.sail} stroke="#C5D2E8" strokeWidth={1} />
            <path d="M75 18 H85 M75 27 H85" stroke="#C5D2E8" strokeWidth={1.2} />
          </g>
        ))}
      </Live>
      <circle cx={74} cy={42} r={4.5} fill="#F6C343" />
      <Live move="dash" d="4.4s" x0="-34px" x1="42px">
        <circle cx={32} cy={90} r={6.5} fill={url.ball} />
        <circle cx={30} cy={88} r={1.8} fill="#FFFFFF" />
      </Live>
      <Live move="nod" d="4.4s" amp="16deg" o="50% 0%">
        <path
          d="M12 46 L22 88 H28"
          stroke="#64748B"
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path d="M11.5 44 L14 56" stroke="#FF8A3D" strokeWidth={6} strokeLinecap="round" />
      </Live>
      <Twinkle x={34} y={28} r={4} delay={-0.9} />
    </>
  );
}

export function GoKart() {
  const { defs, url } = usePaints({
    body: diag('#FF9A7E', '#EF4335', '#B0231B'),
    helmet: ball('#BFE0FF', '#3B86F7', '#1D47AE'),
    visor: diag('#3A3178', '#120E33'),
    suit: ['#FFD04D', '#F09A1E'],
  });
  const wheel = (x: number, r: number) => (
    <g>
      <circle cx={x} cy={90} r={r} fill="#1F2937" />
      <g className="la la-spin" style={lv({ d: '0.4s' })}>
        <circle cx={x} cy={90} r={r * 0.5} fill="#FFD04D" />
        <path
          d={`M${x - r * 0.45} 90 h${r * 0.9} M${x} ${90 - r * 0.45} v${r * 0.9}`}
          stroke="#B8740F"
          strokeWidth={2}
        />
      </g>
    </g>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={104} rx={50} ry={5} />
      <SpeedLines x={0} ys={[44, 56, 68]} />
      {[0, 1].map((i) => (
        <circle
          key={i}
          className="la la-cross"
          style={lv({ d: '1.2s', delay: `${-i * 0.6}s`, x0: '4px', x1: '-16px', y1: '-4px' })}
          cx={10}
          cy={88}
          r={5}
          fill="#FFFFFF"
          opacity={0.85}
        />
      ))}
      <Live move="bob" d="0.4s" amp="-1.4px">
        <path d="M20 56 H34 V82 H20 Q16 82 16 78 V60 Q16 56 20 56Z" fill="#33415F" />
        <path d="M36 80 Q34 56 48 54 Q60 54 62 70 L72 74 V84 H36Z" fill={url.suit} />
        <path d="M56 62 L74 64" stroke="#E8891A" strokeWidth={7} strokeLinecap="round" />
        <path d="M72 56 L80 74" stroke="#26304D" strokeWidth={4.5} strokeLinecap="round" />
        <circle cx={50} cy={39} r={17} fill={url.helmet} />
        <path d="M50 33 H67 Q68 44 62 47 H52 Q48 46 48 40 Q48 34 50 33Z" fill={url.visor} />
        <path d="M54 35.5 h8 l-5 8 h-3Z" fill="#FFFFFF" opacity={0.35} />
        <path
          d="M36 30 Q42 23 52 22.5"
          stroke="#FFFFFF"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M14 82 H66 L78 70 H98 Q112 74 114 88 V92 H14Z" fill={url.body} />
        <circle cx={92} cy={82} r={7.5} fill="#FFFFFF" />
        <path
          d="M90 79.5 L93 78 V86.5"
          stroke="#EF4335"
          strokeWidth={2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Gloss d="M79 72 H97 Q106 75 109 81 Q96 75 76 77Z" opacity={0.5} />
      </Live>
      {wheel(30, 14)}
      {wheel(96, 11.5)}
    </>
  );
}

export function WaterSlide() {
  const { defs, url } = usePaints({
    slide: diag('#FFD27A', '#FF9A3D', '#EA6E1E'),
    inner: diag('#CFF3FF', '#69C8F2'),
    tower: ['#A99BFF', '#5B45D6'],
    water: ['#5BC0EE', '#5BC0EE00'],
    ring: ball('#FFC0D4', '#F0507F'),
  });
  const path = 'M30 24 Q72 20 70 40 Q68 54 44 54 Q24 56 28 70 Q32 82 60 80 Q82 78 92 90';
  return (
    <>
      {defs}
      <path
        d="M14 26 V96 M34 26 V96 M14 44 H34 M14 60 H34 M14 76 H34"
        stroke={url.tower}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <path d="M8 26 H40 L24 8Z" fill={url.tower} />
      <Live move="wave" d="1.8s" amp="-9deg" o="0% 50%">
        <path d="M24 9 V0 L36 4 L24 8Z" fill="#FF7FA8" />
      </Live>
      <path
        d={path}
        stroke={url.slide}
        strokeWidth={19}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d={path}
        stroke={url.inner}
        strokeWidth={11}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        className="la la-glow"
        style={lv({ d: '1.4s', lo: 0.3 })}
        d={path}
        stroke="#FFFFFF"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeDasharray="5 9"
        fill="none"
      />
      <Live move="dash" d="4s" x0="-54px" y0="-52px" x1="16px" y1="12px">
        <ellipse cx={80} cy={78} rx={15} ry={8} fill={url.ring} />
        <ellipse cx={80} cy={76} rx={7} ry={3} fill="#B92E5E" />
        <circle cx={80} cy={64} r={8} fill="#FFD2B0" />
        <path d="M72 62 Q73 54 80 54 Q88 54 88 62 Q80 58 72 62Z" fill="#5B3A22" />
        <path
          d="M76.5 66.5 q3.5 4 7 0"
          stroke="#8B3A22"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M72 72 L62 62 M88 72 L97 60"
          stroke="#FFD2B0"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      </Live>
      {[
        [98, 84, 0],
        [108, 78, -0.6],
        [90, 76, -1.2],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-rise"
          style={lv({ d: '1.8s', delay: `${delay}s`, amp: '-14px' })}
          cx={x}
          cy={y}
          r={3}
          fill="#FFFFFF"
          opacity={0.95}
        />
      ))}
      <MovingWater fill={url.water} y={94} crestY={102} />
    </>
  );
}

export function Treasure() {
  const { defs, url } = usePaints({
    wood: diag('#D08A4E', '#95572A', '#6A3A18'),
    lid: ['#E0A062', '#9A5C2C'],
    gold: ball('#FFF6C0', '#FFC93D', '#D98A12'),
    brass: diag('#FFE9A0', '#E8AE36'),
    light: glow('#FFE27A'),
    gem: diag('#A8E6FF', '#3B9BE8'),
    ruby: diag('#FFB3C4', '#E03A66'),
  });
  const coins = [
    [36, 60],
    [48, 55],
    [60, 58],
    [72, 54],
    [84, 60],
    [42, 65],
    [66, 65],
    [78, 66],
  ];
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={46} ry={5.5} />
      <circle
        className="la la-pulse"
        style={lv({ d: '2.6s', s: 1.16 })}
        cx={60}
        cy={52}
        r={42}
        fill={url.light}
      />
      <Live move="nod" d="4s" amp="-5deg" o="50% 100%">
        <path d="M16 48 Q16 16 60 16 Q104 16 104 48 L98 53 Q60 40 22 53Z" fill={url.lid} />
        <path d="M22 53 Q60 40 98 53 L96 57 Q60 46 24 57Z" fill="#4A2610" />
        <path
          d="M34 21 Q31 34 33 49 M86 21 Q89 34 87 49"
          stroke={url.brass}
          strokeWidth={6}
          fill="none"
        />
        <Gloss d="M24 38 Q30 24 48 20 Q34 28 28 44Z" opacity={0.35} />
      </Live>
      <path d="M18 60 H102 V70 H18Z" fill="#4A2610" />
      {coins.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={8} fill={url.gold} />
          <circle
            cx={x}
            cy={y}
            r={5}
            fill="none"
            stroke="#C97A12"
            strokeWidth={1.2}
            opacity={0.6}
          />
        </g>
      ))}
      <path d="M50 50 l6 -6 h8 l6 6 l-10 11Z" fill={url.gem} />
      <path
        d="M50 50 h20 M56 44 l4 6 l4 -6 M60 50 v11"
        stroke="#FFFFFF"
        strokeWidth={1.1}
        fill="none"
        opacity={0.7}
      />
      <path d="M82 50 l5 -4 l6 2 l0 6 l-6 5 l-5 -4Z" fill={url.ruby} />
      <path d="M16 68 H104 V96 Q104 103 97 103 H23 Q16 103 16 96Z" fill={url.wood} />
      <path d="M16 80 H104 M16 91 H104" stroke="#4A2610" strokeWidth={1.8} opacity={0.45} />
      <rect x={14} y={66} width={92} height={6} rx={3} fill={url.brass} />
      <path d="M33 70 V103 M87 70 V103" stroke={url.brass} strokeWidth={7} />
      <rect x={51} y={66} width={18} height={20} rx={4} fill={url.brass} />
      <path
        d="M60 72 a3.4 3.4 0 0 1 1.8 6.2 v4 h-3.6 v-4 a3.4 3.4 0 0 1 1.8 -6.2Z"
        fill="#4A2610"
      />
      <Twinkle x={38} y={48} r={5} delay={-0.3} />
      <Twinkle x={90} y={36} r={4} delay={-1.2} />
      <Twinkle x={64} y={34} r={4.5} fill="#FFF6C0" delay={-1.9} />
    </>
  );
}

export function MagicHat() {
  const { defs, url } = usePaints({
    hat: side('#3E4A78', '#232B52', '#12173A'),
    band: ['#FF9FC0', '#D93F73'],
    fur: diag('#FFFFFF', '#E3EAF5'),
    ear: ['#FFC4D6', '#FF8FB4'],
    brim: ['#4B5890', '#1A2148'],
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={40} ry={5} />
      <ellipse cx={60} cy={62} rx={46} ry={11} fill={url.brim} />
      <ellipse cx={60} cy={61} rx={31} ry={7} fill="#0B0F2A" />
      <Live move="peek" d="4.4s" amp="34px">
        <Live move="rock" d="2.2s" amp="5deg" o="50% 100%">
          <path d="M46 34 Q36 4 46 4 Q55 6 55 32Z M74 34 Q84 4 74 4 Q65 6 65 32Z" fill={url.fur} />
          <path
            d="M48 30 Q42 10 47 10 Q51 12 52 30Z M72 30 Q78 10 73 10 Q69 12 68 30Z"
            fill={url.ear}
          />
        </Live>
        <ellipse cx={60} cy={46} rx={21} ry={19} fill={url.fur} />
        <Eyes x={60} y={43} gap={18} r={3} />
        <path d="M57 49 h6 l-3 3.5Z" fill="#FF7FA8" />
        <path
          d="M60 52 q-4 4 -7 1 M60 52 q4 4 7 1"
          stroke="#64748B"
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
        <circle cx={46} cy={50} r={3.4} fill="#FFC4D6" />
        <circle cx={74} cy={50} r={3.4} fill="#FFC4D6" />
      </Live>
      <path d="M28 62 A32 7.5 0 0 0 92 62 L87 100 Q86 107 60 107 Q34 107 33 100Z" fill={url.hat} />
      <path d="M14 62 A46 11 0 0 0 106 62 A46 14 0 0 1 14 62Z" fill={url.brim} />
      <path d="M30 78 Q60 86 90 78 L88.5 90 Q60 98 31.5 90Z" fill={url.band} />
      <Gloss d="M34 74 Q38 76 42 77 L45 103 Q38 102 37 98Z" opacity={0.18} />
      <Live move="rock" d="2.4s" amp="9deg" o="100% 100%">
        <path d="M112 74 L92 38" stroke="#12173A" strokeWidth={5} strokeLinecap="round" />
        <path d="M94.5 42 L92 38" stroke="#FFFFFF" strokeWidth={5} strokeLinecap="round" />
      </Live>
      <Twinkle x={90} y={26} r={7} fill="#FFE27A" delay={-0.2} />
      <Twinkle x={104} y={16} r={4} delay={-0.9} />
      <Twinkle x={18} y={34} r={4.5} fill="#FFE27A" delay={-1.5} />
      <Twinkle x={28} y={18} r={3} delay={-2} />
    </>
  );
}

export function Pottery() {
  const { defs, url } = usePaints({
    clay: side('#F3B48A', '#D9824F', '#A9562C'),
    wheel: side('#E3EAF5', '#94A3B8'),
    base: ['#8C97C9', '#4E5A94'],
    hand: ['#FFDCBC', '#F0B188'],
    glaze: side('#A8ECF0', '#4FB9C9', '#26808F'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={110} rx={36} ry={4} />
      <path d="M48 94 H72 L78 109 H42Z" fill={url.base} />
      <ellipse cx={60} cy={95} rx={44} ry={9} fill="#7C8AA8" />
      <ellipse cx={60} cy={91} rx={44} ry={9} fill={url.wheel} />
      <Live move="glow" d="0.8s" lo={0.3}>
        <path
          d="M22 91 A38 6.5 0 0 1 50 85 M98 91 A38 6.5 0 0 1 70 97"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <Live move="billow" d="2.6s" s={1.05} o="50% 100%">
        <path
          d="M48 22 H72 Q70 32 74 40 Q88 52 86 70 Q84 86 72 91 H48 Q36 86 34 70 Q32 52 46 40 Q50 32 48 22Z"
          fill={url.clay}
        />
        <path d="M37 58 Q60 66 83 58 L86 70 Q60 78 34 70Z" fill={url.glaze} />
        <path
          d="M40 50 Q60 57 80 50 M36 78 Q60 86 84 78"
          stroke="#8A4320"
          strokeWidth={1.8}
          fill="none"
          opacity={0.5}
        />
        <path
          d="M42 68 q4 -5 8 0 t8 0 t8 0 t8 0"
          stroke="#FFFFFF"
          strokeWidth={2.2}
          fill="none"
          strokeLinecap="round"
        />
        <ellipse cx={60} cy={22} rx={12} ry={3.6} fill="#8A4320" />
        <Gloss d="M44 48 Q40 56 41 72 Q43 82 48 86 Q38 82 37 68 Q37 54 44 48Z" opacity={0.5} />
      </Live>
      <Live move="bob" d="2.6s" amp="-4px">
        <path
          d="M4 60 Q16 50 28 56 Q38 58 38 64 Q38 69 30 68 Q36 72 32 76 Q22 80 4 78Z"
          fill={url.hand}
        />
        <path
          d="M116 60 Q104 50 92 56 Q82 58 82 64 Q82 69 90 68 Q84 72 88 76 Q98 80 116 78Z"
          fill={url.hand}
        />
      </Live>
      <Twinkle x={92} y={26} r={4} delay={-0.8} />
    </>
  );
}

export function Disco() {
  const { defs, url } = usePaints({
    ball: ball('#FFFFFF', '#C9C2FF', '#7E6BE0', '#3F2F9A'),
    pink: ['#FF7FC0', '#FF7FC000'],
    cyan: ['#6FE0FF', '#6FE0FF00'],
    gold: ['#FFE27A', '#FFE27A00'],
  });
  const tiles = [
    [48, 32, '#FF9FD0'],
    [60, 30, '#FFFFFF'],
    [72, 33, '#8FE8FF'],
    [42, 43, '#FFFFFF'],
    [54, 42, '#8FE8FF'],
    [66, 42, '#FFE9A0'],
    [78, 44, '#FFFFFF'],
    [40, 55, '#FFE9A0'],
    [52, 55, '#FFFFFF'],
    [65, 55, '#FF9FD0'],
    [78, 55, '#8FE8FF'],
    [47, 67, '#8FE8FF'],
    [60, 68, '#FFE9A0'],
    [72, 67, '#FFFFFF'],
  ] as const;
  return (
    <>
      {defs}
      <Live move="rock" d="3s" amp="14deg" o="50% 0%">
        <path d="M52 62 L14 116 H46Z" fill={url.pink} opacity={0.8} />
      </Live>
      <Live move="rock" d="3s" amp="-14deg" delay="-1s" o="50% 0%">
        <path d="M68 62 L74 116 H106Z" fill={url.cyan} opacity={0.8} />
      </Live>
      <Live move="rock" d="3.6s" amp="10deg" delay="-0.5s" o="50% 0%">
        <path d="M60 64 L46 118 H74Z" fill={url.gold} opacity={0.8} />
      </Live>
      <path d="M60 0 V20" stroke="#94A3B8" strokeWidth={2.6} />
      <rect x={54} y={16} width={12} height={7} rx={2.5} fill="#64748B" />
      <circle cx={60} cy={50} r={30} fill={url.ball} />
      <path
        d="M34 36 Q60 42 86 36 M30.5 49 Q60 56 89.5 49 M34 63 Q60 70 86 63 M46 24 Q38 50 46 76 M60 20 V80 M74 24 Q82 50 74 76"
        stroke="#4B3AA8"
        strokeWidth={1.5}
        fill="none"
        opacity={0.55}
      />
      {tiles.map(([x, y, c], i) => (
        <rect
          key={i}
          className="la la-glow"
          style={lv({ d: '1.6s', delay: `${-(i * 0.37) % 1.6}s`, lo: 0.05 })}
          x={x - 4}
          y={y - 3.5}
          width={8}
          height={7}
          rx={1.5}
          fill={c}
        />
      ))}
      <Gloss d="M38 40 Q44 27 56 24 Q46 32 43 48 Q36 48 38 40Z" opacity={0.75} />
      <Twinkle x={92} y={28} r={6} delay={-0.3} />
      <Twinkle x={24} y={40} r={4.5} delay={-1.1} />
      <Twinkle x={98} y={66} r={3.6} fill="#FFE27A" delay={-1.7} />
      {[
        [24, 100, '#FF7FC0'],
        [44, 106, '#FFE27A'],
        [76, 105, '#6FE0FF'],
        [96, 99, '#B79BFF'],
      ].map(([x, y, c], i) => (
        <ellipse
          key={i}
          className="la la-appear"
          style={lv({ d: '2s', delay: `${-i * 0.5}s` })}
          cx={Number(x)}
          cy={Number(y)}
          rx={9}
          ry={3.4}
          fill={String(c)}
        />
      ))}
    </>
  );
}
