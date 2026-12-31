'use client';

import { ball, diag, Eyes, glow, Gloss, GroundShadow, Live, lv, side, usePaints } from '../paint';
import { Flame, Steam, Twinkle } from '../parts';

/**
 * More to eat, alive: a pancake that flips, an ice cream that melts a little,
 * a food truck, noodles, a pizza, tea for two, a lantern with dates, a
 * crayfish in a party hat and a basket from the forest.
 */

export function Pancakes() {
  const { defs, url } = usePaints({
    plate: ['#FFFFFF', '#D9E0EA'],
    cake: ['#FFD48A', '#E79A3E'],
    edge: ['#D98A32', '#B56A1E'],
    syrup: ['#B5541C', '#8A3710'],
    berry: ball('#8FA8FF', '#3F55C4'),
    red: ball('#FF9A8A', '#D8362C'),
  });
  const cake = (y: number, w = 32) => (
    <g>
      <path
        d={`M${60 - w} ${y} V${y + 7} A${w} 9 0 0 0 ${60 + w} ${y + 7} V${y}Z`}
        fill={url.edge}
      />
      <ellipse cx={60} cy={y} rx={w} ry={9} fill={url.cake} />
    </g>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={101} rx={46} ry={6} />
      <ellipse cx={60} cy={92} rx={50} ry={13} fill={url.plate} />
      <ellipse cx={60} cy={90} rx={38} ry={8.5} fill="#E9EEF5" />
      {cake(82, 34)}
      {cake(71, 33)}
      {cake(60)}
      <path
        d="M36 58 Q40 51 60 51 Q82 51 85 59 Q86 63 82 63 Q80 74 76 74 Q72 74 72 65 Q66 67 60 66 Q58 80 53.5 80 Q49 80 50 65 Q40 64 36 58Z"
        fill={url.syrup}
      />
      <Gloss d="M44 55 Q56 51 72 54 Q58 55 48 59Z" opacity={0.4} />
      <Live move="flip" d="3.8s" amp="-30px" turn="360deg">
        <rect x={51} y={45} width={18} height={11} rx={3.5} fill="#FFF0A8" />
        <rect x={51} y={45} width={18} height={5} rx={2.5} fill="#FFFBE0" />
      </Live>
      <circle cx={24} cy={88} r={5.5} fill={url.berry} />
      <circle cx={33} cy={94} r={5} fill={url.berry} />
      <circle cx={95} cy={90} r={6} fill={url.red} />
      <path
        d="M95 84.5 l-3 -3 M95 84.5 l3 -3.5"
        stroke="#3FA65A"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Steam xs={[42, 78]} y={44} />
    </>
  );
}

export function IceCream() {
  const { defs, url } = usePaints({
    cone: diag('#FFD48A', '#E79A3E', '#C97A24'),
    pink: ball('#FFD9E6', '#FF8FB4', '#E0588A'),
    mint: ball('#DDFBEA', '#86E0BB', '#3DB58A'),
    van: ball('#FFFDF0', '#FFE9A8', '#F0C25A'),
    cherry: ball('#FF9A8A', '#C4231B'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={110} rx={16} ry={3.5} />
      <Live move="rock" d="3.6s" amp="4deg" o="50% 100%">
        <path d="M38 58 H82 L63 107 Q60 112 57 107Z" fill={url.cone} />
        <path
          d="M46 60 L66 100 M58 60 L70 86 M74 60 L54 100 M62 60 L50 86"
          stroke="#A85F16"
          strokeWidth={1.8}
          opacity={0.6}
        />
        <circle cx={44} cy={46} r={18} fill={url.mint} />
        <circle cx={76} cy={46} r={18} fill={url.van} />
        <circle cx={60} cy={30} r={19} fill={url.pink} />
        <path
          d="M32 56 Q36 52 40 57 Q44 64 48 57 Q54 52 58 58 Q61 68 65 58 Q70 52 75 57 Q79 63 83 57 Q87 53 89 55 Q86 64 60 64 Q36 64 32 56Z"
          fill="#FFFFFF"
          opacity={0.5}
        />
        {[
          [52, 24, 20, '#7ED6FF'],
          [66, 22, -30, '#FFE27A'],
          [72, 34, 50, '#8BE3A6'],
          [50, 36, -50, '#FFFFFF'],
          [61, 38, 10, '#B79BFF'],
        ].map(([x, y, r, c]) => (
          <rect
            key={`${x}`}
            x={Number(x) - 3}
            y={Number(y) - 1.2}
            width={6}
            height={2.4}
            rx={1.2}
            fill={String(c)}
            transform={`rotate(${r} ${x} ${y})`}
          />
        ))}
        <path
          d="M60 10 Q62 4 68 3"
          stroke="#3FA65A"
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
        />
        <circle cx={60} cy={13} r={5.5} fill={url.cherry} />
        <Gloss d="M46 22 Q52 13 62 13 Q52 19 49 31 Q44 29 46 22Z" opacity={0.7} />
      </Live>
      <Live move="fall" d="3.4s" amp="26px" turn="0deg">
        <path d="M80 66 q3.5 5 0 8 q-3.5 -3 0 -8Z" fill="#FFD56B" />
      </Live>
      <Twinkle x={18} y={26} r={4.5} delay={-0.4} />
      <Twinkle x={102} y={24} r={3.5} delay={-1.3} />
    </>
  );
}

export function FoodTruck() {
  const { defs, url } = usePaints({
    body: ['#FF9A7E', '#F0503F', '#C93A2E'],
    cab: ['#FFFFFF', '#DCE5F0'],
    hatch: ['#5B3A22', '#38210F'],
    glass: diag('#DDF1FF', '#7DB4EC'),
    bun: ['#FFD48A', '#E08A2E'],
  });
  return (
    <>
      {defs}
      <GroundShadow cy={102} rx={50} ry={6} />
      <Live move="bob" d="2.6s" amp="-7px">
        <path d="M34 14 Q34 6 46 6 Q58 6 58 14Z" fill={url.bun} />
        <rect x={32} y={13} width={28} height={4} rx={2} fill="#4CC26B" />
        <rect x={33} y={16} width={26} height={4.5} rx={2} fill="#7A4320" />
        <path d="M34 20 H58 Q58 25 53 25 H39 Q34 25 34 20Z" fill={url.bun} />
        <path
          d="M40 10 h2 M47 9 h2 M52 12 h2"
          stroke="#FFF6D6"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </Live>
      <path d="M46 26 V32" stroke="#475569" strokeWidth={2.4} />
      <rect x={8} y={32} width={78} height={58} rx={8} fill={url.body} />
      <path d="M86 50 H98 Q104 50 107 58 L112 72 V84 Q112 90 106 90 H86Z" fill={url.cab} />
      <path d="M91 55 H98 Q101 55 103 60 L106 69 H91Z" fill={url.glass} />
      <rect x={17} y={48} width={54} height={22} rx={3} fill={url.hatch} />
      <circle cx={34} cy={58} r={6} fill="#FFD2B0" />
      <path d="M27 54 Q27 47 34 47 Q41 47 41 54Z" fill="#FFFFFF" />
      <path d="M26 70 Q26 64 34 64 Q42 64 42 70Z" fill="#7CC0FF" />
      {[52, 60].map((x, i) => (
        <circle
          key={x}
          className="la la-glow"
          style={lv({ d: '1.8s', delay: `${-i * 0.9}s`, lo: 0.35 })}
          cx={x}
          cy={55}
          r={2.6}
          fill="#FFE27A"
        />
      ))}
      <Live move="wave" d="3.2s" amp="-2deg" o="50% 0%">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M${13 + i * 10.5} 38 h10.5 v9 a5.25 5 0 0 1 -10.5 0Z`}
            fill={i % 2 ? '#FFFFFF' : '#FFB547'}
          />
        ))}
      </Live>
      <rect x={13} y={70} width={62} height={5} rx={2.5} fill="#FFFFFF" />
      <circle cx={108} cy={78} r={3} fill="#FFE27A" />
      <Gloss d="M14 34 H80 Q83 34 84 37 H11 Q12 34 14 34Z" opacity={0.5} />
      {[28, 92].map((x) => (
        <g key={x}>
          <circle cx={x} cy={91} r={10} fill="#1F2937" />
          <circle cx={x} cy={91} r={4.5} fill="#CBD5E1" />
        </g>
      ))}
    </>
  );
}

export function Noodles() {
  const { defs, url } = usePaints({
    bowl: diag('#FF8A7A', '#E0453A', '#A82A22'),
    soup: ['#FFD27A', '#F0A03A'],
    egg: ball('#FFE27A', '#FF9A1F'),
    stick: side('#C98A54', '#8B5228'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={105} rx={34} ry={5} />
      <Steam xs={[34, 60]} y={44} height={18} />
      <ellipse cx={60} cy={58} rx={46} ry={13} fill="#FFFFFF" />
      <ellipse cx={60} cy={59} rx={41} ry={10} fill={url.soup} />
      <path
        d="M24 58 q6 -6 12 0 t12 0 t12 0 M28 63 q6 -6 12 0 t12 0 t12 0"
        stroke="#FFF3C4"
        strokeWidth={3.4}
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx={42} cy={54} rx={11} ry={6} fill="#FFFFFF" />
      <circle cx={42} cy={53.5} r={4} fill={url.egg} />
      <path d="M66 50 l5 -9 q12 2 15 9 q-8 7 -20 0Z" fill="#2F7D4F" />
      <circle cx={73} cy={62} r={3} fill="#4CC26B" />
      <circle cx={80} cy={60} r={2.4} fill="#4CC26B" />
      <Live move="bob" d="2.2s" amp="-8px">
        <path
          d="M74 28 q-3 12 0 30 M79 28 q3 12 -1 31 M84 27 q-2 12 1 30"
          stroke="#FFF3C4"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M66 31 L110 14" stroke={url.stick} strokeWidth={4} strokeLinecap="round" />
        <path d="M66 25 L108 4" stroke={url.stick} strokeWidth={4} strokeLinecap="round" />
      </Live>
      <path d="M14 58 Q16 92 42 99 H78 Q104 92 106 58 A46 13 0 0 1 14 58Z" fill={url.bowl} />
      <path
        d="M22 76 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6"
        stroke="#FFFFFF"
        strokeWidth={2.6}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
        opacity={0.85}
      />
      <Gloss d="M20 68 Q24 84 36 92 Q26 90 20 78 Q17 72 20 68Z" opacity={0.45} />
    </>
  );
}

export function Pizza() {
  const { defs, url } = usePaints({
    crust: diag('#F7C27A', '#D88A3A', '#A85F1E'),
    cheese: ball('#FFF3B0', '#FFD04D', '#F5A623'),
    salami: ball('#FF8A6B', '#D83A2B', '#A8231A'),
    leaf: diag('#8BE08A', '#2E9E4F'),
  });
  const slice = 'M60 60 L95 34 A44 44 0 0 1 98 82Z';
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={42} ry={5} />
      <circle cx={58} cy={60} r={47} fill={url.crust} />
      <circle cx={58} cy={60} r={40} fill={url.cheese} />
      <path d="M58 60 L93 32 A46 46 0 0 1 97 86Z" fill="#FFF0E0" />
      <path
        d="M58 60 L58 18 M58 60 L20 46 M58 60 L30 92 M58 60 L72 100"
        stroke="#E8952A"
        strokeWidth={1.8}
        opacity={0.8}
      />
      {[
        [40, 34],
        [28, 60],
        [47, 80],
        [66, 30],
        [66, 84],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r={6.5} fill={url.salami} />
          <circle cx={x! - 2} cy={y! - 2} r={1.4} fill="#FFC4B0" opacity={0.8} />
        </g>
      ))}
      <path
        d="M44 56 q-8 -8 -2 -13 q8 4 2 13Z M54 70 q9 -4 12 3 q-6 6 -12 -3Z M34 76 q-8 0 -8 -7 q8 -1 8 7Z"
        fill={url.leaf}
      />
      <Live move="bob" d="2.8s" amp="-6px">
        <g transform="translate(9 -4)">
          <path
            d="M66 60 Q72 68 70 78 M74 56 Q78 70 76 84"
            stroke="#FFD04D"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
            opacity={0.9}
          />
          <path d={slice} fill={url.crust} />
          <path d="M60 60 L90 38 A37 37 0 0 1 92.5 78Z" fill={url.cheese} />
          <circle cx={83} cy={54} r={6} fill={url.salami} />
          <circle cx={86} cy={69} r={5} fill={url.salami} />
          <path d="M72 60 q2 -7 7 -5 q0 6 -7 5Z" fill={url.leaf} />
        </g>
      </Live>
      <Gloss d="M24 40 Q34 22 54 19 Q36 28 29 48 Q22 50 24 40Z" opacity={0.5} />
    </>
  );
}

export function Teapot() {
  const { defs, url } = usePaints({
    pot: diag('#FFFFFF', '#E3ECFA', '#B9CBE8'),
    tea: ['#E8A04D', '#B5651D'],
    tier: ['#FFFFFF', '#E9D6F2'],
    rose: ball('#FFD9E6', '#F06C9B'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={104} rx={46} ry={5.5} />
      <Live move="nod" d="4.4s" amp="-9deg" o="80% 90%">
        <path
          d="M78 52 Q100 46 98 66 Q96 80 78 82"
          stroke={url.pot}
          strokeWidth={6.5}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M32 60 Q22 58 20 46 Q19 40 12 40 Q14 34 22 36 Q30 38 32 48 L40 56Z"
          fill={url.pot}
        />
        <path d="M30 66 Q30 42 57 42 Q84 42 84 66 Q84 88 57 88 Q30 88 30 66Z" fill={url.pot} />
        <ellipse cx={57} cy={43} rx={16} ry={4.5} fill="#D5E1F3" />
        <path d="M43 41 Q46 33 57 33 Q68 33 71 41Z" fill={url.pot} />
        <circle cx={57} cy={30} r={4} fill={url.rose} />
        <g transform="translate(57 66)">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx={0} cy={-6.5} r={4.6} fill={url.rose} transform={`rotate(${a})`} />
          ))}
          <circle r={3.6} fill="#FFE27A" />
          <path d="M-9 6 q-8 0 -9 -7 q8 -1 9 7Z M9 6 q8 0 9 -7 q-8 -1 -9 7Z" fill="#59B77C" />
        </g>
        <Gloss d="M38 54 Q42 47 52 46 Q42 52 40 68 Q35 66 38 54Z" opacity={0.95} />
      </Live>
      <path d="M10 86 H36 Q36 102 23 102 Q10 102 10 86Z" fill={url.pot} />
      <ellipse cx={23} cy={86} rx={13} ry={3.6} fill={url.tea} />
      <path d="M36 89 q7 0 6 5 t-9 3" stroke="#C6D5EC" strokeWidth={2.6} fill="none" />
      <Steam xs={[19, 28]} y={80} height={12} />
      <path d="M82 96 H112 L108 102 H86Z" fill={url.tier} />
      <path d="M88 96 q0 -8 9 -8 q9 0 9 8Z" fill="#FFB0C8" />
      <circle cx={97} cy={86} r={2.6} fill="#D8362C" />
    </>
  );
}

/** Iftar: a lantern that glows, the new moon, and dates to break the fast. */
export function Lantern() {
  const { defs, url } = usePaints({
    brass: diag('#FFE9A0', '#E8AE36', '#A86F12'),
    pane: ['#FFF6CF', '#FFC04D'],
    light: glow('#FFD25E'),
    moon: ball('#FFFBE3', '#FFD968'),
    date: diag('#A5613A', '#5B2C14'),
    plate: ['#FFFFFF', '#D6DDEA'],
  });
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={44} ry={5} />
      <Live move="rock" d="7s" amp="6deg">
        <path d="M94 12 A14 14 0 1 0 108 34 A11.5 11.5 0 1 1 94 12Z" fill={url.moon} />
      </Live>
      <Twinkle x={20} y={26} r={4} fill="#FFF3C4" />
      <Twinkle x={74} y={14} r={3} fill="#FFF3C4" delay={-1.2} />
      <circle
        className="la la-pulse"
        style={lv({ d: '2.8s', s: 1.14 })}
        cx={50}
        cy={62}
        r={40}
        fill={url.light}
      />
      <Live move="rock" d="4.2s" amp="3deg" o="50% 0%">
        <circle cx={50} cy={13} r={5} stroke={url.brass} strokeWidth={3} fill="none" />
        <path d="M34 36 Q38 22 50 18 Q62 22 66 36Z" fill={url.brass} />
        <rect x={30} y={35} width={40} height={6} rx={3} fill={url.brass} />
        <path d="M33 41 H67 L63 86 H37Z" fill={url.pane} />
        <Flame x={50} y={80} size={0.72} />
        <path
          d="M33 41 H67 L63 86 H37Z M50 41 V54 M50 72 V86"
          stroke={url.brass}
          strokeWidth={3}
          fill="none"
          strokeLinejoin="round"
        />
        <path d="M50 50 L58 62 L50 74 L42 62Z" stroke={url.brass} strokeWidth={2.4} fill="none" />
        <rect x={32} y={85} width={36} height={7} rx={3} fill={url.brass} />
        <rect x={37} y={92} width={26} height={8} rx={3} fill={url.brass} />
        <Gloss d="M39 45 H45 L43 80 H41Z" opacity={0.6} />
      </Live>
      <ellipse cx={91} cy={98} rx={22} ry={6.5} fill={url.plate} />
      {[
        [82, 93, -18],
        [96, 93, 14],
        [89, 87, -4],
      ].map(([x, y, r]) => (
        <g key={x} transform={`rotate(${r} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx={8.5} ry={4.6} fill={url.date} />
          <path
            d={`M${x! - 5} ${y! - 1.5} q5 -2.5 9 -0.5`}
            stroke="#E0A27A"
            strokeWidth={1.4}
            strokeLinecap="round"
            fill="none"
          />
        </g>
      ))}
    </>
  );
}

export function Crayfish() {
  const { defs, url } = usePaints({
    shell: diag('#FF9A7E', '#EB4A36', '#B52A1E'),
    hat: diag('#7CC0FF', '#2F6FE8'),
    dill: diag('#9BE08A', '#3FA65A'),
  });
  const claw = (flip: 1 | -1) => (
    <g transform={`translate(60 0) scale(${flip} 1)`}>
      <Live move="nod" d="2.6s" amp="12deg" delay={flip > 0 ? '0s' : '-0.5s'} o="0% 100%">
        <path
          d="M14 58 Q30 56 33 42"
          stroke="#D63C2A"
          strokeWidth={7}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M26 42 Q20 24 34 14 Q34 24 39 28 Q40 18 48 18 Q52 36 40 44 Q32 48 26 42Z"
          fill={url.shell}
        />
        <Gloss d="M29 36 Q28 26 33 20 Q32 28 34 34Z" opacity={0.5} />
      </Live>
    </g>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={109} rx={30} ry={4} />
      <path
        d="M22 96 Q34 84 46 92 M98 96 Q86 84 74 92"
        stroke={url.dill}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
      {[-1, 1].map((f) => (
        <g
          key={f}
          transform={`translate(60 0) scale(${f} 1)`}
          stroke="#D63C2A"
          strokeWidth={3.6}
          strokeLinecap="round"
          fill="none"
        >
          <path d="M14 66 Q28 66 34 74 M14 74 Q26 76 30 85 M12 82 Q22 85 24 94" />
        </g>
      ))}
      {claw(1)}
      {claw(-1)}
      <path
        d="M48 100 Q40 106 42 112 Q52 108 60 110 Q68 108 78 112 Q80 106 72 100Z"
        fill={url.shell}
      />
      <path
        d="M44 48 Q46 38 60 38 Q74 38 76 48 L74 84 Q72 102 60 104 Q48 102 46 84Z"
        fill={url.shell}
      />
      <path
        d="M46.5 74 Q60 80 73.5 74 M47.5 84 Q60 90 72.5 84 M50 94 Q60 99 70 94"
        stroke="#9A2016"
        strokeWidth={2.2}
        fill="none"
        strokeLinecap="round"
      />
      <Gloss d="M50 46 Q54 41 62 41 Q54 46 52 66 Q47 60 50 46Z" opacity={0.5} />
      <circle cx={51} cy={46} r={5.5} fill="#FFFFFF" />
      <circle cx={69} cy={46} r={5.5} fill="#FFFFFF" />
      <Eyes x={60} y={46.5} gap={18} r={3} />
      <path
        d="M53 58 Q60 65 67 58"
        stroke="#8A1C12"
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
      <Live move="rock" d="1.9s" amp="6deg" o="50% 100%">
        <path d="M47 37 L60 6 L73 37 Q60 42 47 37Z" fill={url.hat} />
        <circle cx={56} cy={28} r={2.4} fill="#FFE27A" />
        <circle cx={64} cy={31} r={2.4} fill="#FF9FC0" />
        <circle cx={60} cy={19} r={2} fill="#FFFFFF" />
        <circle cx={60} cy={6} r={4} fill="#FFE27A" />
      </Live>
      <Twinkle x={18} y={64} r={4} delay={-0.8} />
      <Twinkle x={104} y={62} r={3.4} delay={-1.7} />
    </>
  );
}

/** Berries and mushrooms: what the forest gives in late summer. */
export function Berries() {
  const { defs, url } = usePaints({
    basket: diag('#E3B27A', '#B97A3E', '#8B5528'),
    blue: ball('#A9BCFF', '#4B5FD0', '#2B3890'),
    red: ball('#FFA08E', '#DE3A2E', '#A81E16'),
    cap: ball('#FFE0A0', '#F2A93B', '#C97A1A'),
    stem: ['#FFF8E6', '#EBD8B0'],
    leaf: diag('#8BE08A', '#2E9E4F'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={105} rx={42} ry={5.5} />
      <path d="M24 62 Q26 14 60 14 Q94 14 96 62" stroke="#9A6230" strokeWidth={6} fill="none" />
      <path d="M26 58 Q29 18 60 18" stroke="#E9C08E" strokeWidth={1.8} fill="none" opacity={0.8} />
      <Live move="rock" d="3.4s" amp="4deg" o="50% 100%">
        <path d="M66 62 Q64 46 70 40 H80 Q86 48 82 64Z" fill={url.stem} />
        <path d="M56 42 Q58 24 76 24 Q94 26 94 42 Q76 50 56 42Z" fill={url.cap} />
        <path
          d="M62 44 L68 52 M70 45.5 L73 54 M80 45.5 L78 54 M88 44 L83 52"
          stroke="#D9A24A"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
        <Gloss d="M62 36 Q66 28 76 27 Q68 31 66 39Z" opacity={0.6} />
      </Live>
      <path
        d="M18 56 q8 -14 20 -6 q-4 12 -20 6Z M88 60 q4 -14 16 -8 q-2 12 -16 8Z"
        fill={url.leaf}
      />
      {(
        [
          [32, 58, 'blue'],
          [44, 52, 'red'],
          [56, 58, 'blue'],
          [44, 63, 'blue'],
          [68, 62, 'red'],
          [88, 63, 'blue'],
          [78, 64, 'red'],
        ] as const
      ).map(([x, y, c], i) => (
        <g
          key={i}
          className="la la-hop"
          style={lv({ d: '3.4s', delay: `${-i * 0.45}s`, amp: '-7px' })}
        >
          <circle cx={x} cy={y} r={7.5} fill={url[c]} />
          <circle cx={x - 2.5} cy={y - 2.8} r={2} fill="#FFFFFF" opacity={0.75} />
        </g>
      ))}
      <path d="M16 62 H104 L96 96 Q95 101 90 101 H30 Q25 101 24 96Z" fill={url.basket} />
      <path
        d="M20 74 H100 M22.5 86 H97.5 M36 64 L40 100 M52 64 L53 100 M68 64 L67 100 M84 64 L80 100"
        stroke="#7A4A20"
        strokeWidth={2}
        opacity={0.5}
      />
      <rect x={13} y={59} width={94} height={8} rx={4} fill={url.basket} />
      <Gloss d="M20 61 H100 V63 H20Z" opacity={0.45} />
    </>
  );
}
