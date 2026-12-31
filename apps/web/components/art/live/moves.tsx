'use client';

import { ball, diag, Eyes, Gloss, GroundShadow, Live, lv, side, usePaints } from '../paint';
import { MovingWater, RoundFade, SpeedLines, Twinkle } from '../parts';

/**
 * More to do, alive: a climber who reaches, a swimmer, a running shoe, a
 * cup, a skate, a sled, a husky, a surfer's wave, a snorkel, a raft, a horse,
 * a zip line, an arrow that hits and a rally that goes on.
 */

export function Climbing() {
  const { defs, url } = usePaints({
    wall: diag('#C9BDF5', '#9A86E0', '#6C57BE'),
    shirt: diag('#FFC27A', '#FF8A3D'),
    skin: ['#FFDCBC', '#F0B188'],
    legs: ['#4B6AD8', '#2A3F9A'],
  });
  const holds = [
    [30, 24, '#FFD04D'],
    [82, 20, '#6FDCB4'],
    [90, 52, '#FF7FA8'],
    [26, 60, '#6FDCB4'],
    [32, 92, '#FF9A7E'],
    [84, 88, '#FFD04D'],
    [58, 14, '#FF9A7E'],
  ] as const;
  return (
    <>
      {defs}
      <GroundShadow cy={110} rx={40} ry={4} />
      <path d="M18 108 L14 30 Q14 10 34 8 H92 Q106 8 106 24 L102 108Z" fill={url.wall} />
      <path
        d="M50 8 L44 60 L56 108 M106 40 L74 62 L78 108 M44 60 L15 50"
        stroke="#5B47A8"
        strokeWidth={1.8}
        opacity={0.35}
        fill="none"
      />
      {holds.map(([x, y, c]) => (
        <g key={`${x}-${y}`}>
          <path d={`M${x - 7} ${y + 2} q1 -8 8 -7 q8 0 7 7 q-2 6 -8 5 q-7 0 -7 -5Z`} fill={c} />
          <circle cx={x} cy={y} r={1.4} fill="#FFFFFF" opacity={0.8} />
        </g>
      ))}
      <Live move="bob" d="2.8s" amp="-4px">
        <path d="M60 0 Q63 30 60 66" stroke="#FFFFFF" strokeWidth={2.4} fill="none" />
        <path
          d="M56 74 Q42 78 36 90 M64 74 Q78 74 82 86"
          stroke={url.legs}
          strokeWidth={8}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M34 90 l-5 2 M83 87 l5 1" stroke="#26304D" strokeWidth={6} strokeLinecap="round" />
        <Live move="nod" d="2.8s" amp="-9deg" o="0% 100%">
          <path
            d="M67 52 Q80 42 82 26"
            stroke={url.skin}
            strokeWidth={6.5}
            strokeLinecap="round"
            fill="none"
          />
        </Live>
        <path
          d="M53 52 Q38 46 31 30"
          stroke={url.skin}
          strokeWidth={6.5}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M48 52 Q49 45 60 45 Q71 45 72 52 L68 76 H52Z" fill={url.shirt} />
        <path
          d="M51 69 H69 M56 69 V77 M64 69 V77"
          stroke="#26304D"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <circle cx={60} cy={35} r={10} fill="#5B3A22" />
        <path d="M49 33 Q50 23 60 23 Q70 23 71 33 Q60 29 49 33Z" fill="#F0453A" />
        <Gloss d="M52 30 Q54 25 60 25 Q56 27 55 31Z" opacity={0.6} />
      </Live>
    </>
  );
}

export function Swimming() {
  const { defs, url } = usePaints({
    water: ['#5BC6F0', '#2F8FDC'],
    front: ['#7ED6F7', '#4FB0E800'],
    cap: ball('#FFC0D4', '#F0507F', '#B92E5E'),
    skin: ['#FFDCBC', '#F0B188'],
    lens: diag('#A8ECFF', '#2F86D0'),
  });
  return (
    <>
      {defs}
      <RoundFade>
        <rect x={-4} y={64} width={128} height={60} fill={url.water} />
        <path
          d="M-4 78 H124 M-4 106 H124"
          stroke="#FFFFFF"
          strokeWidth={5}
          strokeDasharray="10 8"
          opacity={0.85}
        />
        <path
          d="M-4 78 H124 M-4 106 H124"
          stroke="#F0507F"
          strokeWidth={5}
          strokeDasharray="10 26"
        />
      </RoundFade>
      <Live move="glide" d="5.2s" x0="-9px" x1="9px">
        <Live move="bob" d="1.8s" amp="-3px">
          <path
            d="M30 78 Q14 76 6 84"
            stroke={url.skin}
            strokeWidth={8}
            strokeLinecap="round"
            fill="none"
          />
          <Live move="rock" d="1.8s" amp="16deg" o="100% 100%">
            <path
              d="M46 72 Q34 40 58 26"
              stroke={url.skin}
              strokeWidth={9}
              strokeLinecap="round"
              fill="none"
            />
          </Live>
          <circle cx={72} cy={62} r={20} fill={url.skin} />
          <path d="M52 60 Q52 40 72 40 Q92 40 92 58 Q74 50 52 60Z" fill={url.cap} />
          <Gloss d="M58 52 Q62 43 72 43 Q64 47 61 54Z" opacity={0.7} />
          <path d="M53 62 Q72 55 92 62" stroke="#26304D" strokeWidth={3} fill="none" />
          <rect
            x={66}
            y={57}
            width={13}
            height={10}
            rx={5}
            fill={url.lens}
            stroke="#26304D"
            strokeWidth={2.4}
          />
          <rect
            x={81}
            y={57}
            width={11}
            height={10}
            rx={5}
            fill={url.lens}
            stroke="#26304D"
            strokeWidth={2.4}
          />
          <path
            d="M76 73 q4 3.5 8 0"
            stroke="#B9573A"
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
          />
        </Live>
      </Live>
      <MovingWater fill={url.front} y={80} crestY={90} />
      {[
        [100, 62, 0],
        [106, 70, -0.7],
        [24, 66, -1.2],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-rise"
          style={lv({ d: '1.8s', delay: `${delay}s`, amp: '-14px' })}
          cx={x}
          cy={y}
          r={3}
          fill="#FFFFFF"
        />
      ))}
    </>
  );
}

export function Running() {
  const { defs, url } = usePaints({
    shoe: diag('#8FE3FF', '#3B9BF0', '#1F62C4'),
    sole: ['#FFFFFF', '#D9E2F0'],
    tongue: ['#FFD27A', '#FF8A3D'],
    foot: side('#FF9A7E', '#F0453A'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={104} rx={46} ry={5} />
      <SpeedLines x={2} ys={[44, 58, 72, 86]} />
      <Live move="hop" d="1.2s" amp="-10px">
        <Live move="rock" d="1.2s" amp="6deg" o="80% 100%">
          <path d="M36 32 L54 26 Q58 26 58 31 L62 44 L40 52Z" fill={url.tongue} />
          <path
            d="M22 42 Q22 36 28 37 Q38 42 46 38 L52 36 Q56 50 72 58 Q88 64 104 66 Q112 68 112 78 V82 H18 Q16 62 22 42Z"
            fill={url.shoe}
          />
          <path d="M20 62 Q38 70 54 82 H18Z" fill={url.foot} />
          <path
            d="M44 72 Q64 78 80 64"
            stroke="#FFFFFF"
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M50 48 l11 -6 M57 54 l11 -6 M65 59 l10 -5"
            stroke="#FFFFFF"
            strokeWidth={3.6}
            strokeLinecap="round"
          />
          <path d="M14 80 H113 Q115 94 104 95 H26 Q14 95 14 84Z" fill={url.sole} />
          <path
            d="M22 95 l4 -6 M36 95 l4 -6 M50 95 l4 -6 M64 95 l4 -6 M78 95 l4 -6 M92 95 l4 -6"
            stroke="#FF8A3D"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Gloss d="M26 42 Q36 46 46 42 Q50 52 60 58 Q40 56 26 50Z" opacity={0.4} />
        </Live>
      </Live>
      {[0, 1].map((i) => (
        <circle
          key={i}
          className="la la-cross"
          style={lv({ d: '1.2s', delay: `${-i * 0.6}s`, x0: '6px', x1: '-14px', y1: '-6px' })}
          cx={14}
          cy={98}
          r={4}
          fill="#FFFFFF"
          opacity={0.9}
        />
      ))}
    </>
  );
}

export function Trophy() {
  const { defs, url } = usePaints({
    gold: side('#FFF3B0', '#FFC93D', '#D98A12'),
    base: ['#7A5CE0', '#43309A'],
    star: ['#FFFFFF', '#FFF3C4'],
  });
  const confetti = [
    [16, 18, '#FF6FA0', 0],
    [102, 16, '#4F8EF7', -1.1],
    [24, 58, '#7ED67A', -2.1],
    [100, 56, '#B07CFF', -0.7],
    [84, 8, '#FFB020', -1.7],
    [38, 6, '#6FE0D0', -2.6],
  ] as const;
  return (
    <>
      {defs}
      <GroundShadow cy={109} rx={30} ry={4.5} />
      <Live move="rock" d="3s" amp="4deg" o="50% 100%">
        <path
          d="M32 26 H18 Q16 52 38 56 M88 26 H102 Q104 52 82 56"
          stroke={url.gold}
          strokeWidth={7}
          fill="none"
          strokeLinecap="round"
        />
        <path d="M30 16 H90 Q92 58 70 68 V80 H50 V68 Q28 58 30 16Z" fill={url.gold} />
        <ellipse cx={60} cy={17} rx={30} ry={5} fill="#C97A12" />
        <ellipse cx={60} cy={16} rx={30} ry={4.4} fill="#FFE27A" />
        <path
          d="M60 30 l4.6 9.4 l10.4 1.5 l-7.5 7.3 l1.8 10.3 l-9.3 -4.9 l-9.3 4.9 l1.8 -10.3 l-7.5 -7.3 l10.4 -1.5Z"
          fill={url.star}
        />
        <Gloss d="M36 24 H42 Q42 50 52 62 Q36 52 36 24Z" opacity={0.7} />
        <rect x={42} y={79} width={36} height={8} rx={3} fill={url.gold} />
        <path d="M38 87 H82 L86 106 H34Z" fill={url.base} />
        <rect x={49} y={92} width={22} height={8} rx={2} fill="#FFE27A" />
      </Live>
      {confetti.map(([x, y, c, delay]) => (
        <rect
          key={`${x}-${y}`}
          className="la la-fall"
          style={lv({ d: '3.2s', delay: `${delay}s`, amp: '44px', turn: '300deg' })}
          x={x}
          y={y}
          width={5.5}
          height={3.4}
          rx={1}
          fill={c}
        />
      ))}
    </>
  );
}

export function Skate() {
  const { defs, url } = usePaints({
    ice: ['#F4FBFF', '#BFE3F8'],
    boot: diag('#FFFFFF', '#E8EEF8', '#B9C7DE'),
    blade: ['#F1F5FB', '#8C9AB5'],
    pom: ball('#FFC0D4', '#F0507F'),
  });
  return (
    <>
      {defs}
      <ellipse cx={60} cy={99} rx={52} ry={12} fill={url.ice} />
      <path
        d="M22 100 Q50 92 90 104 M34 106 Q60 100 74 96"
        stroke="#8CC4E8"
        strokeWidth={1.8}
        strokeLinecap="round"
        fill="none"
      />
      <Live move="glide" d="4.4s" x0="-9px" y0="1px" x1="9px" y1="-1px">
        <Live move="rock" d="2.2s" amp="5deg" o="50% 100%">
          <path
            d="M34 18 H62 Q64 38 70 50 Q92 56 96 68 Q98 80 88 80 H34 Q28 80 28 72 Q30 44 34 18Z"
            fill={url.boot}
          />
          <path
            d="M31 12 H65 Q70 12 70 18 Q70 24 65 24 H31 Q26 24 26 18 Q26 12 31 12Z"
            fill="#FF9FC0"
          />
          <path
            d="M50 32 l14 -3 M52 41 l14 -3 M56 50 l14 -4 M64 58 l13 -5"
            stroke="#F0507F"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <Gloss d="M36 28 H42 Q38 50 37 70 Q32 70 33 60Z" opacity={0.95} />
          <path d="M40 80 V90 M80 80 V90" stroke={url.blade} strokeWidth={6} />
          <path
            d="M26 88 H94 Q104 88 104 80"
            stroke={url.blade}
            strokeWidth={5.5}
            strokeLinecap="round"
            fill="none"
          />
          <Live move="rock" d="1.1s" amp="16deg" o="50% 0%">
            <path d="M46 24 V32" stroke="#E0588A" strokeWidth={2} />
            <circle cx={46} cy={36} r={6} fill={url.pom} />
          </Live>
        </Live>
      </Live>
      <Twinkle x={104} y={28} r={5} delay={-0.4} />
      <Twinkle x={16} y={40} r={4} delay={-1.4} />
      <Twinkle x={92} y={96} r={4} delay={-2} />
    </>
  );
}

export function Sled() {
  const { defs, url } = usePaints({
    snow: ['#FFFFFF', '#CFE2F8'],
    wood: ['#E0A062', '#A5642F'],
    coat: diag('#FF9A7E', '#EF4335', '#B0231B'),
    hat: diag('#7CC0FF', '#2F6FE8'),
    tree: ['#5FB98A', '#2A7A5C'],
  });
  return (
    <>
      {defs}
      {[
        [20, 20, 0],
        [44, 12, -1.1],
        [98, 20, -0.5],
        [106, 48, -1.8],
        [70, 10, -2.4],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-fall"
          style={lv({ d: '3s', delay: `${delay}s`, amp: '34px' })}
          cx={x}
          cy={y}
          r={2.4}
          fill="#FFFFFF"
        />
      ))}
      <path d="M86 58 L96 26 L106 58Z M84 70 L96 42 L108 70Z" fill={url.tree} />
      <path d="M90 42 L96 26 L102 42 Q96 38 90 42Z" fill="#FFFFFF" />
      <RoundFade>
        <path d="M-4 58 Q30 60 62 82 T124 100 V124 H-4Z" fill={url.snow} />
      </RoundFade>
      <Live move="dash" d="4.6s" x0="-60px" y0="-30px" x1="56px" y1="30px">
        <g transform="rotate(26 56 72)">
          <Live move="bob" d="0.5s" amp="-2px">
            <path
              d="M22 84 H84 Q96 84 96 72"
              stroke="#475569"
              strokeWidth={4}
              strokeLinecap="round"
              fill="none"
            />
            <path d="M32 76 V84 M52 76 V84 M72 76 V84" stroke="#475569" strokeWidth={3.4} />
            <rect x={22} y={71} width={64} height={7} rx={3} fill={url.wood} />
            <path
              d="M60 72 L82 70 L86 60"
              stroke="#2A3F9A"
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path d="M34 72 Q32 48 48 46 Q62 48 62 72Z" fill={url.coat} />
            <path d="M54 54 L74 62" stroke="#EF4335" strokeWidth={7} strokeLinecap="round" />
            <circle cx={49} cy={36} r={11} fill="#FFDCBC" />
            <path d="M37 35 Q37 22 49 22 Q61 22 61 33 Q49 29 37 35Z" fill={url.hat} />
            <circle cx={47} cy={20} r={5} fill="#FFFFFF" />
            <circle cx={54} cy={37} r={1.7} fill="#1F2937" />
            <path
              d="M51 42 q3 2.5 6 0"
              stroke="#B9573A"
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
            />
            <Live move="wave" d="0.6s" amp="12deg" o="100% 50%">
              <path d="M40 46 Q28 44 18 50 L20 57 Q30 52 42 53Z" fill="#FFD04D" />
            </Live>
            <rect x={38} y={45} width={20} height={7} rx={3.5} fill="#FFD04D" />
          </Live>
        </g>
      </Live>
    </>
  );
}

export function Husky() {
  const { defs, url } = usePaints({
    coat: diag('#8C9AB8', '#56648A', '#36415F'),
    white: diag('#FFFFFF', '#E3EAF5'),
    harness: ['#FF8A7A', '#D8362C'],
    snow: ['#FFFFFF', '#D0E2F6'],
  });
  return (
    <>
      {defs}
      {[
        [18, 22, 0],
        [102, 18, -1],
        [108, 54, -2],
        [10, 60, -1.5],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-fall"
          style={lv({ d: '3.2s', delay: `${delay}s`, amp: '30px' })}
          cx={x}
          cy={y}
          r={2.4}
          fill="#FFFFFF"
        />
      ))}
      <ellipse cx={60} cy={102} rx={50} ry={9} fill={url.snow} />
      <path d="M32 104 Q28 76 60 74 Q92 76 88 104Z" fill={url.coat} />
      <path d="M46 104 Q44 84 60 82 Q76 84 74 104Z" fill={url.white} />
      <path
        d="M36 86 Q60 98 84 86"
        stroke={url.harness}
        strokeWidth={7}
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={60} cy={92.5} r={4.5} fill="#FFD04D" />
      <Live move="nod" d="3.6s" amp="7deg" o="50% 90%">
        <Live move="rock" d="1.9s" amp="4deg" o="60% 100%">
          <path d="M34 40 Q30 14 38 8 Q50 14 54 32Z" fill={url.coat} />
          <path d="M38 32 Q36 18 39.5 16 Q46 20 48 30Z" fill="#FFC4D6" />
        </Live>
        <Live move="rock" d="1.9s" amp="-4deg" delay="-0.5s" o="40% 100%">
          <path d="M86 40 Q90 14 82 8 Q70 14 66 32Z" fill={url.coat} />
          <path d="M82 32 Q84 18 80.5 16 Q74 20 72 30Z" fill="#FFC4D6" />
        </Live>
        <path
          d="M28 54 Q28 28 60 28 Q92 28 92 54 Q92 68 80 74 Q72 86 60 86 Q48 86 40 74 Q28 68 28 54Z"
          fill={url.coat}
        />
        <path
          d="M60 46 Q54 34 45 38 Q34 44 36 58 Q38 72 48 76 Q52 84 60 84 Q68 84 72 76 Q82 72 84 58 Q86 44 75 38 Q66 34 60 46Z"
          fill={url.white}
        />
        <Live move="blink" d="4.6s">
          {[47, 73].map((x) => (
            <g key={x}>
              <circle cx={x} cy={52} r={4.4} fill="#7CD6FF" />
              <circle cx={x} cy={52} r={2.3} fill="#12173A" />
              <circle cx={x + 1.2} cy={50.5} r={1.1} fill="#FFFFFF" />
            </g>
          ))}
        </Live>
        <path d="M54 62 Q60 58 66 62 Q64 69 60 69 Q56 69 54 62Z" fill="#26304D" />
        <path
          d="M60 69 V73 M50 73 Q55 77 60 73 Q65 77 70 73"
          stroke="#26304D"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
        />
        <Live move="billow" d="0.7s" s={1.08} o="50% 0%">
          <path d="M55 75.5 Q60 78 65 75.5 V82 Q65 88 60 88 Q55 88 55 82Z" fill="#FF7F9A" />
        </Live>
      </Live>
    </>
  );
}

export function Surf() {
  const { defs, url } = usePaints({
    wave: diag('#B8F0F5', '#4FC0E8', '#1F78C8'),
    foam: ['#FFFFFF', '#E3F6FF'],
    board: diag('#FFE27A', '#FFA43D', '#F0692A'),
    sun: ball('#FFF6C8', '#FFB547'),
    front: ['#3FA6E0', '#3FA6E000'],
  });
  return (
    <>
      {defs}
      <Live move="pulse" d="3.6s" s={1.1}>
        <circle cx={92} cy={24} r={12} fill={url.sun} />
      </Live>
      <RoundFade>
        <path
          d="M-6 116 Q-4 40 48 24 Q82 16 96 42 Q82 34 70 42 Q58 52 68 72 Q80 92 126 92 V124 H-6Z"
          fill={url.wave}
        />
        <path
          d="M6 92 Q14 54 48 38 M20 100 Q26 64 56 50 M38 104 Q40 76 60 66"
          stroke="#FFFFFF"
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
          opacity={0.55}
        />
      </RoundFade>
      <Live move="bob" d="1.8s" amp="-3px">
        <path
          d="M34 32 Q48 16 70 20 Q92 24 99 44 Q91 42 87 47 Q83 39 76 45 Q71 37 64 44 Q58 34 50 38 Q44 30 34 32Z"
          fill={url.foam}
        />
      </Live>
      <Live move="bob" d="2.2s" amp="-6px">
        <Live move="rock" d="2.6s" amp="6deg" o="50% 100%">
          <path d="M30 92 Q62 100 104 78 Q92 72 76 76 Q48 80 30 92Z" fill={url.board} />
          <path
            d="M44 90 Q70 88 92 78"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M58 82 L62 68 L74 66 L82 76"
            stroke="#26407A"
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M64 68 Q62 54 70 50 Q78 52 76 67Z" fill="#F0507F" />
          <path
            d="M66 55 L50 60 M74 54 L90 52"
            stroke="#EFAE82"
            strokeWidth={5}
            strokeLinecap="round"
          />
          <circle cx={73} cy={43} r={7.5} fill="#FFDCBC" />
          <path
            d="M65 42 Q66 34 74 35 Q82 36 80 42 Q73 39 65 42Z M66 40 q-7 0 -9 5 q6 2 10 -1Z"
            fill="#E0A23A"
          />
        </Live>
      </Live>
      <MovingWater fill={url.front} y={96} crestY={104} />
    </>
  );
}

export function Snorkel() {
  const { defs, url } = usePaints({
    sea: ['#8FE8F0', '#38AEDC', '#1C6FB8'],
    mask: diag('#FF9A7E', '#EF4335'),
    lens: diag('#E8FBFF', '#8FDCF5'),
    skin: ['#FFDCBC', '#F0B188'],
    tube: ['#FFE27A', '#F6A81E'],
    fishA: side('#FFB547', '#FF7A3D'),
    fishB: side('#C9A8FF', '#7A55E8'),
    coral: ['#FF9FC0', '#E0507A'],
  });
  const fish = (x: number, y: number, fill: string, d: string, delay: string) => (
    <Live move="cross" d={d} delay={delay} x0="34px" x1="-44px" y1="-6px">
      <g transform={`translate(${x} ${y})`}>
        <path d="M-10 0 Q0 -9 11 0 Q0 9 -10 0Z" fill={fill} />
        <Live move="billow" d="0.4s" s={0.7} o="0% 50%">
          <path d="M9 0 L18 -6 V6Z" fill={fill} />
        </Live>
        <circle cx={-5} cy={-1.5} r={1.5} fill="#1F2937" />
        <path d="M1 -6 V6" stroke="#FFFFFF" strokeWidth={2} opacity={0.8} />
      </g>
    </Live>
  );
  return (
    <>
      {defs}
      <circle cx={60} cy={60} r={52} fill={url.sea} />
      <path
        d="M24 98 Q22 82 28 78 Q32 84 32 92 Q36 80 42 80 Q44 92 40 104 A52 52 0 0 1 24 98Z M82 106 Q80 92 86 86 Q92 90 90 98 Q96 88 100 90 Q100 96 97 97 A52 52 0 0 1 82 106Z"
        fill={url.coral}
      />
      <path
        d="M14 34 L30 62 M34 14 L48 44 M82 12 L76 34"
        stroke="#FFFFFF"
        strokeWidth={7}
        strokeLinecap="round"
        opacity={0.18}
      />
      <Live move="bob" d="3s" amp="-4px">
        <path
          d="M88 60 Q96 60 96 48 V14"
          stroke={url.tube}
          strokeWidth={7}
          strokeLinecap="round"
          fill="none"
        />
        <path d="M96 22 V14" stroke="#F0453A" strokeWidth={7} strokeLinecap="round" />
        <circle cx={60} cy={54} r={27} fill={url.skin} />
        <path d="M33 50 Q34 26 60 26 Q86 26 87 50 Q80 36 60 37 Q40 36 33 50Z" fill="#6B3F22" />
        <rect x={35} y={41} width={50} height={25} rx={11} fill={url.mask} />
        <path
          d="M46 45 H74 Q81 45 81 53 Q81 62 73 62 Q66 62 60 56 Q54 62 47 62 Q39 62 39 53 Q39 45 46 45Z"
          fill={url.lens}
        />
        <Eyes x={60} y={53} gap={20} r={3} />
        <path d="M44 47.5 h7 l-6 10 q-4 -2 -4 -6Z" fill="#FFFFFF" opacity={0.6} />
        <path
          d="M54 74 q6 4 12 0 M72 73 Q84 74 88 60"
          stroke="#B9573A"
          strokeWidth={2.6}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      {fish(34, 88, url.fishA, '6s', '0s')}
      {fish(76, 96, url.fishB, '7s', '-3s')}
      {[
        [98, 12, 0],
        [94, 20, -0.9],
        [101, 26, -1.7],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-rise"
          style={lv({ d: '2.6s', delay: `${delay}s`, amp: '-12px' })}
          cx={x}
          cy={y}
          r={3}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.8}
        />
      ))}
    </>
  );
}

export function Raft() {
  const { defs, url } = usePaints({
    tube: diag('#FFC27A', '#FF8A3D', '#D95A16'),
    water: ['#5BBCEE', '#2F86D0'],
    front: ['#8FDCF7', '#8FDCF700'],
    foam: ['#FFFFFF', '#D8F0FF'],
    rock: ['#A9B3CC', '#65708F'],
  });
  const paddler = (x: number, shirt: string, hat: string, delay: string) => (
    <g>
      <path d={`M${x - 8} 72 Q${x - 8} 54 ${x} 54 Q${x + 8} 54 ${x + 8} 72Z`} fill={shirt} />
      <circle cx={x} cy={45} r={8} fill="#F6C09A" />
      <path d={`M${x - 9} 44 Q${x - 9} 34 ${x} 34 Q${x + 9} 34 ${x + 9} 44Z`} fill={hat} />
      <Live move="rock" d="1.5s" amp="13deg" delay={delay} o="50% 30%">
        <path
          d={`M${x + 2} 58 L${x + 14} 90`}
          stroke="#8B5228"
          strokeWidth={3.4}
          strokeLinecap="round"
        />
        <path d={`M${x + 12} 84 l7 -2 l4 12 l-7 3Z`} fill="#FFD04D" />
      </Live>
    </g>
  );
  return (
    <>
      {defs}
      <RoundFade>
        <path d="M-4 66 Q20 56 40 68 T84 66 T124 62 V124 H-4Z" fill={url.water} />
        <path
          d="M-6 74 Q6 58 20 70 Q24 78 14 84 H-6Z M100 66 Q112 54 126 66 V80 H104Z"
          fill={url.rock}
        />
      </RoundFade>
      <Live move="bob" d="1.5s" amp="-6px">
        <Live move="rock" d="1.9s" amp="6deg" o="50% 80%">
          {paddler(38, '#5B8DEF', '#F0453A', '0s')}
          {paddler(60, '#F0507F', '#FFD04D', '-0.25s')}
          {paddler(82, '#4CC2A0', '#5B45D6', '-0.5s')}
          <path
            d="M12 64 Q14 58 22 62 Q30 70 60 70 Q90 70 98 62 Q106 58 108 64 Q110 90 88 92 H32 Q10 90 12 64Z"
            fill={url.tube}
          />
          <path
            d="M24 74 Q60 82 96 74"
            stroke="#FFFFFF"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
            opacity={0.85}
          />
          <path
            d="M20 66 Q18 82 30 88"
            stroke="#FFFFFF"
            strokeWidth={3}
            strokeLinecap="round"
            fill="none"
            opacity={0.5}
          />
        </Live>
      </Live>
      {[
        [16, 78, 0],
        [28, 72, -0.5],
        [100, 76, -0.9],
        [108, 84, -0.3],
      ].map(([x, y, delay]) => (
        <circle
          key={x}
          className="la la-rise"
          style={lv({ d: '1.4s', delay: `${delay}s`, amp: '-16px' })}
          cx={x}
          cy={y}
          r={3.6}
          fill={url.foam}
        />
      ))}
      <MovingWater fill={url.front} y={90} crestY={100} />
    </>
  );
}

export function Horse() {
  const { defs, url } = usePaints({
    coat: diag('#E0A066', '#B56E3A', '#824620'),
    mane: diag('#7A4322', '#45220E'),
    nose: ['#F7D9BC', '#D9A880'],
    strap: ['#FF8A7A', '#C9372B'],
    grass: ['#9BE69A', '#46AE63'],
  });
  return (
    <>
      {defs}
      <ellipse cx={60} cy={103} rx={48} ry={8} fill={url.grass} />
      <Live move="nod" d="3.8s" amp="6deg" o="70% 100%">
        <path
          d="M52 104 Q50 80 56 66 L34 72 Q20 76 16 66 Q14 56 24 50 L48 30 Q54 18 68 18 Q96 24 100 58 Q104 82 98 104Z"
          fill={url.coat}
        />
        <path
          d="M38 40 L20 52 Q10 60 16 70 Q22 78 34 73 L44 66 Q48 52 38 40Z"
          fill={url.nose}
          opacity={0.9}
        />
        <Live move="rock" d="2.2s" amp="7deg" o="50% 100%">
          <path d="M52 28 Q50 10 56 4 Q66 10 66 24Z" fill={url.coat} />
          <path d="M55 24 Q54 13 57 10 Q62 14 62 22Z" fill="#FFC4A8" />
        </Live>
        <Live move="wave" d="2.4s" amp="3deg" o="50% 0%">
          <path
            d="M62 14 Q88 8 102 34 Q114 58 106 86 Q102 78 98 80 Q100 70 94 68 Q98 58 90 56 Q94 46 84 44 Q86 34 74 34 Q70 24 58 26 Q56 18 62 14Z"
            fill={url.mane}
          />
        </Live>
        <path d="M58 16 Q46 22 46 36 Q54 30 62 30Z" fill={url.mane} />
        <Eyes x={55} y={42} gap={0} r={3.8} />
        <ellipse cx={23} cy={60} rx={2.4} ry={3.2} fill="#7A4322" />
        <path
          d="M19 70 Q26 72 32 68"
          stroke="#7A4322"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M37 40 Q48 50 46 66 M46 55 L74 34 M46 64 Q64 70 88 92"
          stroke={url.strap}
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
        <circle cx={46} cy={60} r={4} fill="none" stroke="#FFD04D" strokeWidth={2.6} />
        <Gloss d="M72 40 Q84 50 86 70 Q78 60 68 56 Q66 44 72 40Z" opacity={0.18} />
      </Live>
      <Live move="rock" d="3s" amp="7deg" o="50% 100%">
        <path d="M20 104 V94" stroke="#2E9E4F" strokeWidth={2.4} strokeLinecap="round" />
        <circle cx={20} cy={92} r={4.4} fill="#FFFFFF" />
        <circle cx={20} cy={92} r={2} fill="#FFB547" />
      </Live>
      <Twinkle x={24} y={26} r={4} delay={-0.9} />
    </>
  );
}

export function Zipline() {
  const { defs, url } = usePaints({
    tree: ball('#A8ECB4', '#46B86C', '#237A48'),
    trunk: ['#B07A4A', '#74481F'],
    shirt: diag('#FF9A7E', '#EF4335'),
    helmet: ball('#FFF0A8', '#FFC23D', '#E08A14'),
  });
  return (
    <>
      {defs}
      <path d="M17 40 V100 M103 56 V104" stroke={url.trunk} strokeWidth={7} strokeLinecap="round" />
      <circle cx={18} cy={34} r={16} fill={url.tree} />
      <circle cx={103} cy={54} r={14.5} fill={url.tree} />
      <circle cx={26} cy={98} r={13} fill={url.tree} />
      <circle cx={44} cy={106} r={10} fill={url.tree} />
      <circle cx={92} cy={102} r={12} fill={url.tree} />
      <path d="M17 26 L104 46" stroke="#475569" strokeWidth={2.6} strokeLinecap="round" />
      <Live move="dash" d="5s" x0="-66px" y0="-15px" x1="66px" y1="15px">
        <Live move="rock" d="1.6s" amp="6deg" o="50% 0%">
          <rect
            x={52}
            y={30}
            width={18}
            height={7}
            rx={3.5}
            fill="#26304D"
            transform="rotate(12 61 33)"
          />
          <path d="M61 36 L58 52" stroke="#26304D" strokeWidth={2.6} />
          <path
            d="M52 58 Q42 46 52 38 M64 58 Q76 50 66 40"
            stroke="#FFDCBC"
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
          />
          <circle cx={58} cy={52} r={9.5} fill="#FFDCBC" />
          <path d="M47.5 51 Q47 40 58 40 Q69 40 68.5 51Z" fill={url.helmet} />
          <path d="M53 54.5 q5 7 10 0Z" fill="#8A2A1A" />
          <circle cx={54} cy={52.5} r={1.5} fill="#1F2937" />
          <circle cx={62} cy={52.5} r={1.5} fill="#1F2937" />
          <path d="M49 64 Q50 60 58 60 Q67 60 68 65 L66 80 H50Z" fill={url.shirt} />
          <path d="M50 75 H66" stroke="#26304D" strokeWidth={3} />
          <path
            d="M54 80 Q48 88 38 86 M62 80 Q66 92 78 90"
            stroke="#2A3F9A"
            strokeWidth={7}
            strokeLinecap="round"
            fill="none"
          />
        </Live>
      </Live>
      <Twinkle x={90} y={24} r={4} delay={-0.6} />
      <Twinkle x={40} y={16} r={3} delay={-1.5} />
    </>
  );
}

export function Archery() {
  const { defs, url } = usePaints({
    white: ball('#FFFFFF', '#E6ECF6'),
    red: ball('#FFA08E', '#E8402F', '#B0231B'),
    blue: ball('#A8D4FF', '#3B86F7', '#1D47AE'),
    gold: ball('#FFF6C0', '#FFC93D'),
    leg: diag('#D3A36F', '#8B5E3C'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={36} ry={4.5} />
      <path
        d="M44 84 L32 107 M68 84 L80 107"
        stroke={url.leg}
        strokeWidth={6}
        strokeLinecap="round"
      />
      <Live move="nod" d="3s" amp="2.5deg" o="50% 100%">
        <circle cx={56} cy={52} r={42} fill={url.white} />
        <circle cx={56} cy={52} r={34} fill={url.blue} />
        <circle cx={56} cy={52} r={25} fill={url.red} />
        <circle cx={56} cy={52} r={16} fill={url.white} />
        <circle cx={56} cy={52} r={9} fill={url.gold} />
        <Gloss d="M20 46 Q24 22 48 14 Q30 28 26 52 Q20 54 20 46Z" opacity={0.6} />
        <Live move="rock" d="0.5s" amp="1.5deg" o="0% 100%">
          <path d="M34 66 L16 78" stroke="#8B5228" strokeWidth={3.4} strokeLinecap="round" />
          <path
            d="M16 78 l-8 0 l4 -6 M16 78 l-3 7 l6 -3"
            stroke="#4CC2A0"
            strokeWidth={3.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Live>
      </Live>
      <Live move="cross" d="3s" x0="40px" y0="-22px" x1="-1px" y1="1px">
        <path d="M58 51 L98 28" stroke="#8B5228" strokeWidth={3.8} strokeLinecap="round" />
        <path
          d="M94 30 l5 -10 l7 2 M98 28 l12 0 l3 -7"
          stroke="#FF8A3D"
          strokeWidth={3.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Live>
      <Twinkle x={102} y={62} r={4.5} delay={-0.4} />
      <Twinkle x={96} y={86} r={3.4} delay={-1.3} />
    </>
  );
}

export function Racket() {
  const { defs, url } = usePaints({
    frame: diag('#FF9FC0', '#F0507F', '#A82A58'),
    frameB: diag('#8FD0FF', '#3B86F7', '#1D47AE'),
    ball: ball('#F6FFB0', '#D4EE3D', '#9AB814'),
  });
  const racket = (frame: string) => (
    <>
      <path d="M0 26 V52" stroke="#26304D" strokeWidth={8} strokeLinecap="round" />
      <path
        d="M-8 18 L0 30 L8 18"
        stroke={frame}
        strokeWidth={5}
        fill="none"
        strokeLinejoin="round"
      />
      <ellipse cx={0} cy={-4} rx={19} ry={25} fill="#FFFFFF" opacity={0.55} />
      <path
        d="M-12 -21 V14 M-6 -26 V19 M0 -28 V20 M6 -26 V19 M12 -21 V14 M-17 -14 H17 M-19 -6 H19 M-19 2 H19 M-16 10 H16"
        stroke="#94A3B8"
        strokeWidth={1.1}
      />
      <ellipse cx={0} cy={-4} rx={19} ry={25} fill="none" stroke={frame} strokeWidth={5.5} />
    </>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={42} ry={5} />
      <Live move="rock" d="1.6s" amp="9deg" o="100% 100%">
        <g transform="translate(38 58) rotate(-34) scale(0.96)">{racket(url.frame)}</g>
      </Live>
      <Live move="rock" d="1.6s" amp="9deg" delay="-0.8s" o="0% 100%">
        <g transform="translate(82 58) rotate(34) scale(0.96)">{racket(url.frameB)}</g>
      </Live>
      <Live move="hop" d="1.6s" amp="-12px">
        <circle cx={60} cy={30} r={11} fill={url.ball} />
        <path
          d="M51 24 Q58 30 52 38 M69 23 Q62 29 67 38"
          stroke="#FFFFFF"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
        />
        <Gloss d="M54 24 Q57 21 61 21 Q57 24 56 28Z" opacity={0.8} />
      </Live>
      <Twinkle x={18} y={24} r={4} delay={-0.5} />
      <Twinkle x={104} y={22} r={4} delay={-1.4} />
    </>
  );
}
