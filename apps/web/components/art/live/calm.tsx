'use client';

import { ball, diag, Eyes, Gloss, GroundShadow, Live, lv, usePaints } from '../paint';
import { MovingWater, RoundFade, Steam, Twinkle } from '../parts';

/**
 * More ways to rest, alive: somebody breathing in the lotus seat, warm stones
 * on a back, a hammock between two palms, a wooden hot tub under the stars,
 * and a penguin with a swim ring for those who like it cold.
 */

export function Yoga() {
  const { defs, url } = usePaints({
    sun: ball('#FFF6D0', '#FFD68A', '#FFB86B'),
    top: ['#8FE3CF', '#2FA58F'],
    legs: diag('#A99BFF', '#6F5BE6'),
    skin: ['#FFD9B8', '#F2B48A'],
    mat: ['#FF9FC0', '#E0588A'],
  });
  return (
    <>
      {defs}
      <circle
        className="la la-pulse"
        style={lv({ d: '5s', s: 1.09 })}
        cx={60}
        cy={52}
        r={38}
        fill={url.sun}
        opacity={0.9}
      />
      <circle
        className="la la-ripple"
        style={lv({ d: '5s', s: 1.3 })}
        cx={60}
        cy={52}
        r={42}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2}
      />
      <GroundShadow cy={106} rx={46} ry={4.5} />
      <rect x={12} y={97} width={96} height={8} rx={4} fill={url.mat} />
      <Live move="bob" d="5s" amp="-4px">
        <path
          d="M22 90 Q30 76 60 78 Q90 76 98 90 Q98 98 84 97 Q70 96 60 90 Q50 96 36 97 Q22 98 22 90Z"
          fill={url.legs}
        />
        <path d="M46 82 Q44 52 60 50 Q76 52 74 82 Q60 88 46 82Z" fill={url.top} />
        <path
          d="M49 56 Q34 66 28 84 M71 56 Q86 66 92 84"
          stroke={url.skin}
          strokeWidth={7}
          strokeLinecap="round"
          fill="none"
        />
        <circle cx={28} cy={86} r={4.4} fill={url.skin} />
        <circle cx={92} cy={86} r={4.4} fill={url.skin} />
        <rect x={56} y={42} width={8} height={11} rx={4} fill="#EBA97E" />
        <circle cx={60} cy={33} r={12.5} fill={url.skin} />
        <path d="M47 32 Q46 18 60 18 Q74 18 73 32 Q68 24 60 25 Q52 24 47 32Z" fill="#5B3A22" />
        <circle cx={60} cy={15} r={5.5} fill="#5B3A22" />
        <path
          d="M52.5 34 q2.5 2.4 5 0 M62.5 34 q2.5 2.4 5 0"
          stroke="#5B3A22"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M56 39.5 q4 3 8 0"
          stroke="#C2654A"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
        />
        <Gloss d="M50 58 Q53 53 60 53 Q54 58 52 76 Q48 70 50 58Z" opacity={0.45} />
      </Live>
      <Twinkle x={20} y={30} r={4} delay={-0.5} />
      <Twinkle x={102} y={36} r={3.4} delay={-1.6} />
    </>
  );
}

export function Massage() {
  const { defs, url } = usePaints({
    skin: ['#FFDCBC', '#F0B188'],
    towel: ['#FFFFFF', '#D6E3F2'],
    table: ['#D3A36F', '#94633A'],
    stone: ball('#A9B3CC', '#56607C'),
    petal: ball('#FFE4EE', '#FF8FB4'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={46} ry={4.5} />
      <path d="M26 92 V106 M94 92 V106" stroke={url.table} strokeWidth={7} strokeLinecap="round" />
      <rect x={10} y={82} width={100} height={12} rx={5} fill={url.table} />
      <rect x={10} y={76} width={34} height={9} rx={4.5} fill={url.towel} />
      <path d="M34 78 Q42 58 66 60 Q92 58 104 78 V83 H34Z" fill={url.skin} />
      <path d="M72 60.5 Q94 58 106 76 V83 H72Z" fill={url.towel} />
      <path
        d="M78 66 q14 0 22 10"
        stroke="#B9CBE0"
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
      />
      <circle cx={27} cy={69} r={12} fill={url.skin} />
      <path d="M15 68 Q15 55 28 56 Q39 57 39 66 Q30 60 15 68Z" fill="#6B3F22" />
      <path
        d="M20 71 q2.5 2.4 5 0"
        stroke="#5B3A22"
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M20 76 q3 2 6 0"
        stroke="#C2654A"
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M44 74 Q38 82 28 82"
        stroke={url.skin}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
      />
      {[
        [51, 57, 0],
        [62, 55.5, -0.6],
      ].map(([x, y, delay]) => (
        <g key={x} className="la la-bob" style={lv({ d: '3.6s', delay: `${delay}s`, amp: '-2px' })}>
          <ellipse cx={x} cy={y} rx={7} ry={4.4} fill={url.stone} />
          <ellipse cx={x! - 2} cy={y! - 1.6} rx={2.6} ry={1} fill="#FFFFFF" opacity={0.6} />
        </g>
      ))}
      <Steam xs={[51, 62]} y={49} height={16} />
      <Live move="rock" d="4s" amp="6deg" o="50% 100%">
        <g transform="translate(94 34)">
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cy={-9} rx={6} ry={8.5} fill={url.petal} transform={`rotate(${a})`} />
          ))}
          <circle r={4} fill="#FFD04D" />
        </g>
      </Live>
      <Twinkle x={26} y={34} r={4} delay={-0.9} />
    </>
  );
}

export function Hammock() {
  const { defs, url } = usePaints({
    sand: ['#FFEBB8', '#F2C46A'],
    trunk: diag('#D3A36F', '#8B5E3C'),
    leaf: diag('#7FE0A0', '#2A9A5C'),
    cloth: diag('#FF9FC0', '#F0507F', '#B92E5E'),
    sun: ball('#FFF6C8', '#FFB547'),
  });
  const palm = (flip: 1 | -1, delay: string) => (
    <g transform={flip === 1 ? undefined : 'translate(120 0) scale(-1 1)'}>
      <path
        d="M12 102 Q22 66 20 34"
        stroke={url.trunk}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M13 92 l8 2 M16.5 78 l8 1 M19 64 l7 0 M20 50 l6 -1"
        stroke="#6E4527"
        strokeWidth={1.6}
        opacity={0.6}
      />
      <Live move="rock" d="3.8s" amp="4deg" delay={delay} o="40% 60%">
        <path
          d="M20 34 Q30 18 48 26 Q34 28 20 34Z M20 34 Q36 30 46 44 Q32 38 20 34Z M20 34 Q18 16 30 8 Q30 22 20 34Z M20 34 Q6 20 -2 28 Q8 30 20 34Z M20 34 Q6 34 0 48 Q12 42 20 34Z"
          fill={url.leaf}
        />
        <circle cx={19} cy={37} r={3.4} fill="#7A4A20" />
        <circle cx={25} cy={38} r={3} fill="#8B5E3C" />
      </Live>
    </g>
  );
  return (
    <>
      {defs}
      <Live move="pulse" d="4s" s={1.08}>
        <circle cx={60} cy={26} r={13} fill={url.sun} />
      </Live>
      <ellipse cx={60} cy={102} rx={52} ry={10} fill={url.sand} />
      {palm(1, '0s')}
      {palm(-1, '-1.3s')}
      <Live move="rock" d="3.4s" amp="3deg" o="50% -60%">
        <path d="M22 58 Q60 102 98 58" stroke="#FFFFFF" strokeWidth={2} fill="none" />
        <circle cx={43} cy={68} r={8.5} fill="#FFD2B0" />
        <path d="M34.5 67 Q35 58 44 59 Q50 60 51 65 Q42 63 34.5 67Z" fill="#5B3A22" />
        <path d="M39 68 h5 M46 68 h4" stroke="#1F2937" strokeWidth={3.4} strokeLinecap="round" />
        <path
          d="M42 73 q3 2 5 0"
          stroke="#C2654A"
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M84 68 q6 -8 9 -4 q1 4 -5 8Z" fill="#FFD2B0" />
        <path d="M24 60 Q60 78 96 60 Q86 94 60 94 Q34 94 24 60Z" fill={url.cloth} />
        <path
          d="M32 71 Q60 88 88 71 M40 82 Q60 94 80 82"
          stroke="#FFFFFF"
          strokeWidth={3}
          fill="none"
          opacity={0.75}
        />
      </Live>
    </>
  );
}

export function HotTub() {
  const { defs, url } = usePaints({
    sky: ['#2A2C6E', '#6A58B4', '#F0A08A'],
    wood: ['#D89A62', '#9A5F30'],
    water: ['#A8ECF5', '#4FB9DA'],
    skinA: ['#FFDCBC', '#F0B188'],
    skinB: ['#D9A074', '#A96B40'],
  });
  return (
    <>
      {defs}
      <circle cx={60} cy={58} r={52} fill={url.sky} />
      <Twinkle x={30} y={26} r={3.6} fill="#FFF3C4" />
      <Twinkle x={90} y={24} r={3} delay={-1} />
      <Twinkle x={62} y={14} r={2.6} delay={-1.7} />
      <path
        d="M96 78 l8 -18 l8 18Z M98 68 l6 -14 l6 14Z M8 78 l7 -16 l7 16Z M10 68 l5 -12 l5 12Z"
        fill="#23407A"
      />
      <GroundShadow cy={108} rx={44} ry={4.5} />
      <Steam xs={[28, 60, 92]} y={50} height={22} />
      <Live move="bob" d="3.2s" amp="-2.4px">
        <circle cx={42} cy={54} r={11} fill={url.skinA} />
        <path d="M31 52 Q30 41 42 41 Q54 41 53 52 Q46 46 31 52Z" fill="#E0A23A" />
        <circle cx={42} cy={40} r={5} fill="#E0A23A" />
        <path
          d="M36.5 55 q2 2 4 0 M43.5 55 q2 2 4 0 M39 60 q3 3 6 0"
          stroke="#5B3A22"
          strokeWidth={1.7}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <Live move="bob" d="3.2s" amp="-2.4px" delay="-1.4s">
        <circle cx={78} cy={54} r={11} fill={url.skinB} />
        <rect x={67} y={42} width={22} height={7} rx={3.5} fill="#FFFFFF" />
        <path
          d="M72.5 54 q2 2 4 0 M79.5 54 q2 2 4 0 M75 59 q3 3 6 0"
          stroke="#3A2414"
          strokeWidth={1.7}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <ellipse cx={60} cy={68} rx={46} ry={9.5} fill={url.water} />
      {[36, 60, 84, 48, 72].map((x, i) => (
        <circle
          key={x}
          className="la la-rise"
          style={lv({ d: '2.2s', delay: `${-i * 0.45}s`, amp: '-9px', s: 1.2 })}
          cx={x}
          cy={68 + (i % 2) * 4}
          r={2.6}
          fill="#FFFFFF"
          opacity={0.9}
        />
      ))}
      <path d="M12 68 A48 10.5 0 0 0 108 68 L102 100 Q60 114 18 100Z" fill={url.wood} />
      <path
        d="M26 76 L29 104 M40 79 L42 107 M60 80 V109 M80 79 L78 107 M94 76 L91 104"
        stroke="#6E4527"
        strokeWidth={2}
        opacity={0.55}
      />
      <path
        d="M13.5 80 Q60 98 106.5 80 M16.5 96 Q60 112 103.5 96"
        stroke="#CBD5E1"
        strokeWidth={3.4}
        fill="none"
      />
      <Gloss d="M18 76 Q22 78 26 79 L28 98 Q24 98 21 96Z" opacity={0.3} />
    </>
  );
}

/** A cold dip: a penguin in a swim ring among the ice, who thinks it is lovely. */
export function Penguin() {
  const { defs, url } = usePaints({
    coat: diag('#4B5A8C', '#26305C', '#161D40'),
    belly: ['#FFFFFF', '#DCE7F5'],
    ring: diag('#FF9A8A', '#E8483B'),
    ice: diag('#FFFFFF', '#CDEBFB', '#8CCBEE'),
    water: ['#5BB4EC', '#5BB4EC00'],
    beak: ['#FFC04D', '#F08A1E'],
  });
  return (
    <>
      {defs}
      <path d="M4 82 L16 62 L30 68 L38 84Z M86 84 L94 64 L108 60 L118 84Z" fill={url.ice} />
      <Live move="bob" d="2.6s" amp="-5px">
        <Live move="rock" d="3.2s" amp="4deg" o="50% 80%">
          <Live move="flap" d="0.9s" s={0.75} o="50% 0%">
            <path
              d="M34 56 Q18 58 16 74 Q26 76 38 68Z M86 56 Q102 50 106 38 Q94 38 82 50Z"
              fill={url.coat}
            />
          </Live>
          <path
            d="M60 12 C40 12 34 30 34 52 C34 80 42 96 60 96 C78 96 86 80 86 52 C86 30 80 12 60 12Z"
            fill={url.coat}
          />
          <path
            d="M60 40 C46 36 42 24 50 24 Q56 24 60 30 Q64 24 70 24 C78 24 74 36 60 40Z M60 38 C46 40 42 56 43 68 C44 84 52 92 60 92 C68 92 76 84 77 68 C78 56 74 40 60 38Z"
            fill={url.belly}
          />
          <Eyes x={60} y={30.5} gap={17} r={3} />
          <path d="M54 36 Q60 32 66 36 Q62 44 60 44 Q58 44 54 36Z" fill={url.beak} />
          <circle cx={47} cy={38} r={3} fill="#FF9FB4" opacity={0.8} />
          <circle cx={73} cy={38} r={3} fill="#FF9FB4" opacity={0.8} />
          <Gloss d="M42 32 Q46 18 58 16 Q48 24 44 46 Q38 44 42 32Z" opacity={0.3} />
          <path
            d="M26 68 Q26 58 36 60 Q60 70 84 60 Q94 58 94 68 Q94 84 60 86 Q26 84 26 68Z"
            fill={url.ring}
          />
          <path
            d="M34 60 L31 80 L41 83 L44 63Z M55 65 H65 V86 H55Z M76 63 L79 83 L89 80 L86 60Z"
            fill="#FFFFFF"
          />
          <Gloss d="M30 66 Q34 62 40 64 Q60 71 80 64 Q60 76 30 66Z" opacity={0.4} />
        </Live>
      </Live>
      <MovingWater fill={url.water} y={84} crestY={96} />
      <RoundFade>
        <Live move="bob" d="3.4s" amp="-3px" delay="-1s">
          <path
            d="M16 98 L30 92 L42 98 L36 106 H20Z M80 102 L92 95 L104 101 L98 109 H84Z"
            fill={url.ice}
          />
        </Live>
      </RoundFade>
      <Twinkle x={24} y={28} r={4} delay={-0.5} />
      <Twinkle x={98} y={24} r={3.4} delay={-1.4} />
    </>
  );
}
