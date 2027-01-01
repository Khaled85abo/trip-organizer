'use client';

import { ball, diag, Eyes, glow, Gloss, GroundShadow, Live, lv, usePaints } from '../paint';
import { Bird, MovingWater, Twinkle } from '../parts';

/**
 * More of the wild, alive: a moose that chews, a whale that spouts, a tent
 * with its lamp on, the sun going down, a farm and a sprout in good hands.
 */

export function Moose() {
  const { defs, url } = usePaints({
    fur: diag('#B98458', '#7F5232', '#55341D'),
    snout: ['#CFA078', '#9C6B45'],
    antler: diag('#FFE9C0', '#E0B676', '#B3823F'),
    tree: diag('#7FCF9A', '#2E8C5A'),
    grass: ['#9BE69A', '#46AE63'],
  });
  const antler = (
    <path
      d="M44 34 Q30 38 22 32 Q8 32 4 16 Q10 20 13 17 Q12 8 18 5 Q20 14 25 15 Q26 6 33 5 Q33 16 38 20 Q42 24 48 26Z"
      fill={url.antler}
    />
  );
  return (
    <>
      {defs}
      <path d="M8 96 L18 62 L28 96Z M94 96 L104 58 L114 96Z" fill={url.tree} />
      <ellipse cx={60} cy={102} rx={50} ry={9} fill={url.grass} />
      <path d="M30 104 Q28 74 60 70 Q92 74 90 104Z" fill={url.fur} />
      <Live move="nod" d="5s" amp="4deg" o="50% 90%">
        {antler}
        <g transform="translate(120 0) scale(-1 1)">{antler}</g>
        <Live move="rock" d="2.6s" amp="8deg" o="100% 100%">
          <path d="M42 40 Q28 36 24 44 Q32 52 44 48Z" fill={url.fur} />
        </Live>
        <Live move="rock" d="2.6s" amp="-8deg" delay="-0.7s" o="0% 100%">
          <path d="M78 40 Q92 36 96 44 Q88 52 76 48Z" fill={url.fur} />
        </Live>
        <path d="M42 44 Q42 26 60 26 Q78 26 78 44 L76 66 H44Z" fill={url.fur} />
        <Eyes x={60} y={46} gap={21} r={3.2} />
        <Live move="billow" d="1.2s" s={1.05} o="50% 0%">
          <path d="M42 70 Q40 56 60 56 Q80 56 78 70 Q79 90 60 90 Q41 90 42 70Z" fill={url.snout} />
          <ellipse cx={52} cy={68} rx={3} ry={4} fill="#4A2E1A" />
          <ellipse cx={68} cy={68} rx={3} ry={4} fill="#4A2E1A" />
          <path
            d="M51 80 Q60 86 69 80"
            stroke="#4A2E1A"
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
          />
        </Live>
        <Gloss d="M48 36 Q52 29 60 29 Q54 34 52 44 Q46 44 48 36Z" opacity={0.3} />
        <Live move="rock" d="1.2s" amp="8deg" o="0% 50%">
          <path
            d="M66 82 Q80 80 86 70"
            stroke="#3FA65A"
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
          />
          <path d="M84 72 q0 -8 8 -9 q0 9 -8 9Z M79 77 q6 -2 10 3 q-7 3 -10 -3Z" fill="#4CC26B" />
        </Live>
      </Live>
    </>
  );
}

export function Whale() {
  const { defs, url } = usePaints({
    body: diag('#7CB4F5', '#3B78D8', '#1F4A9E'),
    belly: ['#FFFFFF', '#CFE0F5'],
    water: ['#4FA6E8', '#4FA6E800'],
    jet: ['#FFFFFF', '#BFE6FF'],
  });
  return (
    <>
      {defs}
      <Bird
        x={100}
        y={20}
        scale={0.75}
        motion={lv({ d: '8s', x0: '20px', x1: '-92px', y1: '8px' })}
      />
      <Live move="bob" d="3.4s" amp="-5px">
        <Live move="rock" d="4.2s" amp="3.5deg" o="50% 70%">
          {[
            ['M42 38 Q42 22 28 20 Q18 20 18 28', 0],
            ['M44 38 Q44 22 58 20 Q68 20 68 28', -0.4],
            ['M43 38 V14', -0.8],
          ].map(([d, delay]) => (
            <path
              key={String(d)}
              className="la la-glow"
              style={lv({ d: '1.6s', delay: `${delay}s`, lo: 0.35 })}
              d={String(d)}
              stroke={url.jet}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
            />
          ))}
          <Live move="nod" d="3.4s" amp="-10deg" o="0% 100%">
            <path
              d="M88 60 Q96 52 96 40 Q84 38 82 28 Q94 26 101 36 Q108 26 119 30 Q116 40 105 42 Q106 58 94 72Z"
              fill={url.body}
            />
          </Live>
          <path
            d="M8 68 Q8 38 42 38 Q74 38 84 58 Q90 66 100 60 Q100 92 58 94 Q8 96 8 68Z"
            fill={url.body}
          />
          <path d="M9 72 Q30 82 56 78 Q74 76 84 84 Q74 94 56 94 Q12 95 9 72Z" fill={url.belly} />
          <path
            d="M20 80 Q30 88 42 90 M32 81 Q42 88 54 90 M46 80 Q56 86 66 88"
            stroke="#A9C4E6"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
          <Eyes x={25} y={64} gap={0} r={3.4} />
          <path
            d="M12 72 Q20 78 30 75"
            stroke="#1B3C80"
            strokeWidth={2.6}
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={34} cy={70} r={3.2} fill="#FF9FC0" opacity={0.75} />
          <path d="M50 76 Q48 90 60 96 Q66 86 62 76Z" fill="#2B5FBA" />
          <Gloss d="M16 56 Q22 43 40 42 Q28 48 22 60 Q14 64 16 56Z" opacity={0.5} />
        </Live>
      </Live>
      <MovingWater fill={url.water} y={88} crestY={98} />
    </>
  );
}

export function Tent() {
  const { defs, url } = usePaints({
    sky: ['#23295F', '#54489E', '#C98AB8'],
    left: diag('#FFC27A', '#FF8A3D', '#DB5F1B'),
    right: diag('#FFA45C', '#E0661A', '#B5470C'),
    inside: ball('#FFF6C8', '#FFCF5E', '#E8942A'),
    grass: ['#5FBF8A', '#2A7A5C'],
    tree: ['#2E6E72', '#1B4552'],
    moon: ball('#FFFBE3', '#FFD968'),
  });
  return (
    <>
      {defs}
      <circle cx={60} cy={58} r={52} fill={url.sky} />
      <circle cx={88} cy={28} r={8} fill={url.moon} />
      <Twinkle x={34} y={24} r={3.6} fill="#FFF3C4" />
      <Twinkle x={56} y={14} r={2.6} delay={-0.9} />
      <Twinkle x={20} y={44} r={2.6} delay={-1.7} />
      <path d="M12 86 L24 44 L36 86Z M92 86 L102 50 L111 80 L108 86Z" fill={url.tree} />
      <path d="M10.5 82 Q60 72 109.5 82 A52 52 0 0 1 10.5 82Z" fill={url.grass} />
      <path d="M60 30 L18 92 H60Z" fill={url.left} />
      <path d="M60 30 L102 92 H60Z" fill={url.right} />
      <path d="M60 46 L42 92 H78Z" fill={url.inside} />
      <circle
        className="la la-glow"
        style={lv({ d: '3s', lo: 0.45 })}
        cx={60}
        cy={76}
        r={13}
        fill="#FFF6C8"
        opacity={0.8}
      />
      <Live move="wave" d="3s" amp="4deg" o="100% 0%">
        <path d="M60 46 L42 92 H50 Q54 70 60 46Z" fill="#FFD9A0" />
      </Live>
      <Live move="wave" d="3s" amp="-4deg" delay="-1s" o="0% 0%">
        <path d="M60 46 L78 92 H70 Q66 70 60 46Z" fill="#F7B26A" />
      </Live>
      <path
        d="M60 30 L56 24 M60 30 L64 24 M18 92 L10 97 M102 92 L110 97"
        stroke="#FFE9C0"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Gloss d="M56 38 L30 78 L26 80 L55 36Z" opacity={0.4} />
      {[
        [30, 70, 0],
        [94, 66, -1.3],
        [84, 50, -2.2],
      ].map(([x, y, delay]) => (
        <g
          key={x}
          className="la la-cross"
          style={lv({
            d: '5s',
            delay: `${delay}s`,
            x0: '-8px',
            y0: '6px',
            x1: '10px',
            y1: '-12px',
          })}
        >
          <circle cx={x} cy={y} r={1.9} fill="#FFF08A" />
        </g>
      ))}
    </>
  );
}

export function Sunset() {
  const { defs, url } = usePaints({
    sky: ['#6A4FB8', '#E0709A', '#FFB26B', '#FFE0A0'],
    sun: ball('#FFFBE0', '#FFD968', '#FF9A3D'),
    light: glow('#FFF0A8'),
    sea: ['#FF9A6B', '#8A5AB8', '#3F3A8C'],
    hill: ['#4A3A86', '#2C2560'],
  });
  return (
    <>
      {defs}
      <path d="M8 66 A52 52 0 0 1 112 66Z" fill={url.sky} />
      <circle
        className="la la-pulse"
        style={lv({ d: '3.6s', s: 1.14 })}
        cx={60}
        cy={58}
        r={36}
        fill={url.light}
      />
      <Live move="bob" d="6s" amp="4px">
        <circle cx={60} cy={54} r={18} fill={url.sun} />
      </Live>
      <Live move="cross" d="12s" x0="20px" x1="-24px">
        <path
          d="M22 38 h22 q4 0 4 3 t-4 3 h-26 q-4 0 -4 -3 t4 -3 M78 28 h18 q3 0 3 2.5 t-3 2.5 h-22 q-3 0 -3 -2.5 t3 -2.5"
          fill="#FFFFFF"
          opacity={0.6}
        />
      </Live>
      <Bird
        x={36}
        y={26}
        scale={0.8}
        color="#3A2A66"
        motion={lv({ d: '9s', x0: '-14px', x1: '40px', y1: '-6px' })}
      />
      <Bird
        x={48}
        y={32}
        scale={0.6}
        color="#3A2A66"
        motion={lv({ d: '9s', delay: '-0.3s', x0: '-14px', x1: '40px', y1: '-6px' })}
      />
      <path d="M8 62 Q20 50 34 60 Q40 66 44 66 H8Z M112 62 Q98 54 86 66 H112Z" fill={url.hill} />
      <path d="M8 66 H112 A52 52 0 0 1 8 66Z" fill={url.sea} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          className="la la-glow"
          style={lv({ d: '2.2s', delay: `${-i * 0.45}s`, lo: 0.25 })}
          d={`M${60 - (18 - i * 2.4)} ${72 + i * 7} H${60 + (18 - i * 2.4)}`}
          stroke="#FFF0A8"
          strokeWidth={3.4}
          strokeLinecap="round"
        />
      ))}
      <Live move="bob" d="3s" amp="-1.6px">
        <path d="M84 84 H102 Q100 90 94 90 H90 Q85 90 84 84Z" fill="#2C2560" />
        <path d="M93 82 V66 L102 80Z" fill="#FFF3DC" />
      </Live>
    </>
  );
}

export function Farm() {
  const { defs, url } = usePaints({
    barn: diag('#FF8A7A', '#D8402F', '#A0261A'),
    roof: ['#6B7899', '#3E4A6E'],
    grass: ['#A8E88F', '#4CAE58'],
    wool: ball('#FFFFFF', '#F4F6FB', '#CBD5E5'),
    sun: ball('#FFF6C8', '#FFB547'),
  });
  return (
    <>
      {defs}
      <Live move="spin" d="16s">
        <circle cx={24} cy={26} r={10} fill={url.sun} />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path
            key={a}
            d="M24 12 V8"
            stroke="#FFB547"
            strokeWidth={3}
            strokeLinecap="round"
            transform={`rotate(${a} 24 26)`}
          />
        ))}
      </Live>
      <ellipse cx={60} cy={96} rx={54} ry={14} fill={url.grass} />
      <path d="M44 90 V50 L54 30 H90 L100 50 V90Z" fill={url.barn} />
      <path
        d="M39 53 L51 27 Q52 25 55 25 H89 Q92 25 93 27 L105 53 L98 55 L87 33 H57 L46 55Z"
        fill={url.roof}
      />
      <path d="M60 90 V64 H84 V90Z" fill="#7A1C12" stroke="#FFFFFF" strokeWidth={3} />
      <path d="M60 64 L84 90 M84 64 L60 90" stroke="#FFFFFF" strokeWidth={2.6} />
      <circle cx={72} cy={47} r={6} fill="#7A1C12" stroke="#FFFFFF" strokeWidth={2.6} />
      <Live move="hop" d="2.8s" amp="-6px">
        <path
          d="M22 92 V102 M30 92 V102 M40 92 V102"
          stroke="#3A3F55"
          strokeWidth={3.4}
          strokeLinecap="round"
        />
        <path
          d="M14 84 a8 8 0 0 1 6 -12 a9 9 0 0 1 15 -2 a9 9 0 0 1 13 7 a8 8 0 0 1 -3 15 a10 10 0 0 1 -13 3 a10 10 0 0 1 -14 -3 a7 7 0 0 1 -4 -8Z"
          fill={url.wool}
        />
        <Live move="nod" d="3.6s" amp="12deg" o="100% 30%">
          <path d="M8 76 Q8 68 15 68 Q23 68 22 78 Q21 88 14 88 Q8 87 8 76Z" fill="#3A3F55" />
          <path d="M20 70 q8 -2 8 3 q-3 4 -8 1Z" fill="#3A3F55" />
          <circle cx={12.5} cy={76} r={1.7} fill="#FFFFFF" />
        </Live>
      </Live>
      <path
        d="M88 98 V86 M98 98 V86 M108 98 V88 M84 90 H112"
        stroke="#FFFFFF"
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      <Live move="rock" d="3s" amp="6deg" o="50% 100%">
        <path d="M54 104 V94" stroke="#2E9E4F" strokeWidth={2.4} strokeLinecap="round" />
        <circle cx={54} cy={92} r={4} fill="#FFFFFF" />
        <circle cx={54} cy={92} r={1.8} fill="#FFB547" />
      </Live>
    </>
  );
}

/** Volunteering: a sprout in two good hands. */
export function Sprout() {
  const { defs, url } = usePaints({
    hand: diag('#FFDCBC', '#EFAE82', '#D08A5C'),
    soil: ['#9A6238', '#5E361A'],
    leaf: diag('#A8F090', '#4CC26B', '#21854A'),
    light: glow('#FFF6B0'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={110} rx={32} ry={4} />
      <circle
        className="la la-pulse"
        style={lv({ d: '3s', s: 1.15 })}
        cx={60}
        cy={44}
        r={38}
        fill={url.light}
      />
      <Live move="rock" d="3.4s" amp="5deg" o="50% 100%">
        <path
          d="M60 78 Q58 60 60 42"
          stroke="#2E9E4F"
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
        />
        <Live move="pulse" d="3.4s" s={1.07} o="100% 100%">
          <path d="M60 46 Q30 48 24 18 Q58 14 60 46Z" fill={url.leaf} />
          <path
            d="M56 42 Q44 32 33 25"
            stroke="#1F7A40"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
            opacity={0.6}
          />
          <Gloss d="M30 22 Q44 21 51 30 Q42 25 34 28Z" opacity={0.6} />
        </Live>
        <Live move="pulse" d="3.4s" s={1.07} delay="-0.6s" o="0% 100%">
          <path d="M60 52 Q62 26 96 28 Q94 58 60 52Z" fill={url.leaf} />
          <path
            d="M64 49 Q76 40 88 34"
            stroke="#1F7A40"
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
            opacity={0.6}
          />
        </Live>
      </Live>
      <path d="M32 82 Q34 68 60 68 Q86 68 88 82Z" fill={url.soil} />
      <circle cx={48} cy={76} r={1.8} fill="#D9A67A" />
      <circle cx={72} cy={75} r={1.8} fill="#D9A67A" />
      <path
        d="M18 74 Q22 70 27 75 L38 86 H60 V108 H46 Q30 106 24 94Z M102 74 Q98 70 93 75 L82 86 H60 V108 H74 Q90 106 96 94Z"
        fill={url.hand}
      />
      <path
        d="M60 88 V107 M38 86 Q46 90 50 96 M82 86 Q74 90 70 96"
        stroke="#B97348"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
        opacity={0.6}
      />
      <Twinkle x={100} y={22} r={4.5} delay={-0.6} />
      <Twinkle x={16} y={46} r={3.6} delay={-1.5} />
    </>
  );
}
