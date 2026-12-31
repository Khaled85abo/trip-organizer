'use client';

import { ball, diag, glow, Gloss, GroundShadow, Live, lv, polar, side, usePaints } from '../paint';
import { Bird, MovingWater, RoundFade, Twinkle } from '../parts';

/**
 * More to see, alive: a canvas being painted, a festival stage, the city's
 * tower, a crooked old town, a lighthouse that sweeps the sea, a window of
 * coloured glass, ruins, a greenhouse, planets, a telescope, a viewpoint and
 * fireworks.
 */

export function Easel() {
  const { defs, url } = usePaints({
    wood: diag('#E0B07C', '#9A6636'),
    sky: ['#8FD0FF', '#FFE3B8'],
    hill: diag('#8BE08A', '#3FA65A'),
    frame: diag('#FFE9A0', '#E8AE36', '#B87E16'),
    sun: ball('#FFF3B0', '#FFB547'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={36} ry={4.5} />
      <path
        d="M60 8 V20 M38 82 L26 108 M82 82 L94 108 M60 84 V102"
        stroke={url.wood}
        strokeWidth={5}
        strokeLinecap="round"
      />
      <rect x={20} y={18} width={80} height={62} rx={5} fill={url.frame} />
      <rect x={27} y={25} width={66} height={48} rx={2} fill={url.sky} />
      <circle
        className="la la-pulse"
        style={lv({ d: '3s', s: 1.12 })}
        cx={74}
        cy={40}
        r={8}
        fill={url.sun}
      />
      <path d="M27 62 Q40 44 56 58 Q70 46 93 62 V73 H27Z" fill={url.hill} />
      <path d="M27 68 Q48 60 93 70 V73 H27Z" fill="#2E8C4E" opacity={0.6} />
      <rect x={16} y={79} width={88} height={7} rx={3.5} fill={url.wood} />
      <Gloss d="M23 20 H60 Q40 24 24 44 Q21 44 21 40 V22 Q21 20 23 20Z" opacity={0.45} />
      <Live move="rock" d="2.2s" amp="9deg" o="100% 100%">
        <g transform="rotate(-36 58 50)">
          <path d="M56 50 H98 L104 47 V56 L98 53 H56Z" fill={url.wood} />
          <rect x={48} y={47} width={10} height={9} rx={2} fill="#CBD5E1" />
          <path d="M48 47 Q36 47 32 52 Q38 57 48 56Z" fill="#F0507F" />
        </g>
      </Live>
      <path
        d="M36 50 q5 -4 9 0 t9 0"
        stroke="#F0507F"
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
      />
      <Twinkle x={104} y={20} r={4} delay={-0.6} />
    </>
  );
}

export function Festival() {
  const { defs, url } = usePaints({
    roof: diag('#FF9FC0', '#F0507F', '#B92E5E'),
    stage: ['#7A5CE0', '#4B34A6'],
    back: ['#2F2768', '#1C1748'],
    beam: ['#FFE27A', '#FFE27A00'],
    beamB: ['#7CE0FF', '#7CE0FF00'],
  });
  const flags = ['#FFB547', '#4CC2A0', '#5B8DEF', '#FF7FA8', '#FFE27A', '#4CC2A0', '#5B8DEF'];
  const crowd = [14, 28, 42, 56, 70, 84, 98, 108];
  return (
    <>
      {defs}
      <path d="M22 92 V38 H98 V92Z" fill={url.back} />
      <Live move="rock" d="2.6s" amp="9deg" o="50% 0%">
        <path d="M40 38 L22 90 H54Z" fill={url.beam} opacity={0.75} />
      </Live>
      <Live move="rock" d="2.6s" amp="-9deg" delay="-0.7s" o="50% 0%">
        <path d="M80 38 L66 90 H98Z" fill={url.beamB} opacity={0.7} />
      </Live>
      <path d="M12 38 Q60 4 108 38 L102 46 Q60 22 18 46Z" fill={url.roof} />
      <Gloss d="M24 34 Q60 12 92 32 Q60 18 28 38Z" opacity={0.45} />
      <path d="M20 44 V92 M100 44 V92" stroke="#94A3B8" strokeWidth={4} strokeLinecap="round" />
      {flags.map((c, i) => (
        <path
          key={i}
          className="la la-wave"
          style={lv({ d: '1.6s', delay: `${-i * 0.22}s`, amp: '-10deg', o: '50% 0%' })}
          d={`M${24 + i * 10.6} ${47 + Math.round(5 * Math.sin((i / 6) * Math.PI))} h9 l-4.5 9Z`}
          fill={c}
        />
      ))}
      <Live move="hop" d="0.9s" amp="-3px">
        <circle cx={60} cy={63} r={5} fill="#FFD2B0" />
        <path d="M54 61 Q55 56 60 56 Q65 56 66 61 Q60 58 54 61Z" fill="#5B3A22" />
        <path d="M54 82 Q53 69 60 69 Q67 69 66 82Z" fill="#FF8A3D" />
        <path d="M50 80 L72 70" stroke="#8B5228" strokeWidth={3} strokeLinecap="round" />
        <ellipse cx={54} cy={78} rx={6} ry={5} fill="#E0453A" />
      </Live>
      <rect x={14} y={82} width={92} height={9} rx={3} fill={url.stage} />
      {crowd.map((x, i) => (
        <g
          key={x}
          className="la la-bob"
          style={lv({ d: '0.9s', delay: `${-(i % 3) * 0.3}s`, amp: '-4px' })}
        >
          <circle cx={x} cy={98 + (i % 2) * 3} r={6.5} fill={i % 2 ? '#3A3178' : '#4A3F92'} />
          <path
            d={`M${x - 8} 112 Q${x - 8} ${103 + (i % 2) * 3} ${x} ${103 + (i % 2) * 3} Q${x + 8} ${103 + (i % 2) * 3} ${x + 8} 112Z`}
            fill={i % 2 ? '#3A3178' : '#4A3F92'}
          />
          {i % 3 === 1 ? (
            <path
              d={`M${x + 5} 104 l5 -14`}
              stroke="#4A3F92"
              strokeWidth={4}
              strokeLinecap="round"
            />
          ) : null}
        </g>
      ))}
    </>
  );
}

/** Sightseeing: the city's tower and an open-top bus going round it. */
export function Landmark() {
  const { defs, url } = usePaints({
    brick: side('#E88A62', '#C25B3A', '#A34628'),
    roof: diag('#8FE3CF', '#3BB39A'),
    bus: ['#FF8A7A', '#E0453A'],
    tree: ball('#A8ECB4', '#3FB565'),
    gold: ball('#FFF3B0', '#F0A91E'),
  });
  return (
    <>
      {defs}
      <GroundShadow cy={104} rx={48} ry={6} />
      <circle cx={24} cy={78} r={13} fill={url.tree} />
      <circle cx={98} cy={76} r={14} fill={url.tree} />
      <rect x={22.5} y={84} width={3} height={16} rx={1.5} fill="#8B5E3C" />
      <rect x={96.5} y={84} width={3} height={16} rx={1.5} fill="#8B5E3C" />
      <path d="M44 102 L47 44 H73 L76 102Z" fill={url.brick} />
      <path
        d="M45 88 H75 M45.8 74 H74.2 M46.5 60 H73.5"
        stroke="#8E3B22"
        strokeWidth={1.6}
        opacity={0.5}
      />
      {[52, 60, 68].map((x) => (
        <rect key={x} x={x - 2.2} y={64} width={4.4} height={9} rx={2.2} fill="#5B2413" />
      ))}
      <rect x={42} y={38} width={36} height={8} rx={2} fill="#F3D3B8" />
      <path
        d="M46 38 V26 H50 V38 M58 38 V26 H62 V38 M70 38 V26 H74 V38"
        stroke="#F3D3B8"
        strokeWidth={3}
      />
      <path d="M42 27 Q60 6 78 27Z" fill={url.roof} />
      <path d="M59 14 h2 V4 h-2Z" fill="#B87E16" />
      <circle cx={60} cy={6} r={3.6} fill={url.gold} />
      <circle cx={60} cy={53} r={6} fill="#FFFFFF" />
      <path
        d="M60 53 V49.5 M60 53 L62.8 54.6"
        stroke="#1F2937"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Gloss d="M49 46 H54 L51 100 H47Z" opacity={0.25} />
      <Live move="dash" d="6s" x0="-92px" x1="84px">
        <Live move="bob" d="0.5s" amp="-1px">
          <rect x={26} y={86} width={42} height={16} rx={4} fill={url.bus} />
          <path d="M28 87 V80 H60" stroke="#E0453A" strokeWidth={2.4} fill="none" />
          {[35, 44, 53].map((x, i) => (
            <circle key={x} cx={x} cy={82} r={3.6} fill={['#FFD2B0', '#C98A5E', '#F2B98F'][i]} />
          ))}
          {[30, 39, 48, 57].map((x) => (
            <rect key={x} x={x} y={90} width={7} height={5} rx={1.4} fill="#DDF1FF" />
          ))}
        </Live>
        <circle cx={35} cy={103} r={4} fill="#1F2937" />
        <circle cx={59} cy={103} r={4} fill="#1F2937" />
      </Live>
      <Twinkle x={30} y={30} r={4} delay={-0.5} />
      <Twinkle x={94} y={36} r={3} delay={-1.5} />
    </>
  );
}

export function OldTown() {
  const { defs, url } = usePaints({
    a: ['#FFC38A', '#EE8A46'],
    b: ['#F59A86', '#D8553F'],
    c: ['#FFE08A', '#F0B02E'],
    d: ['#A9D6F0', '#5E9ECF'],
    roof: ['#A5533A', '#71301C'],
    stone: ['#D9D4E8', '#A8A1C6'],
  });
  const house = (
    x: number,
    w: number,
    top: number,
    fill: string,
    gable: 'step' | 'bell' | 'point',
    delay: string,
  ) => (
    <Live move="nod" d="5s" amp="1.6deg" delay={delay} o="50% 100%">
      {gable === 'step' ? (
        <path
          d={`M${x} ${top + 14} h${w * 0.18} v-7 h${w * 0.18} v-7 h${w * 0.28} v7 h${w * 0.18} v7 h${w * 0.18} V96 H${x}Z`}
          fill={fill}
        />
      ) : gable === 'bell' ? (
        <path
          d={`M${x} ${top + 16} Q${x + w * 0.22} ${top + 15} ${x + w * 0.24} ${top + 7} Q${x + w * 0.5} ${top - 8} ${x + w * 0.76} ${top + 7} Q${x + w * 0.78} ${top + 15} ${x + w} ${top + 16} V96 H${x}Z`}
          fill={fill}
        />
      ) : (
        <>
          <rect x={x} y={top + 15} width={w} height={81 - top} fill={fill} />
          <path
            d={`M${x - 2} ${top + 17} L${x + w / 2} ${top - 5} L${x + w + 2} ${top + 17}Z`}
            fill={url.roof}
          />
        </>
      )}
      {[0, 1, 2].map((row) =>
        [0.2, 0.6].map((at, i) => (
          <rect
            key={`${row}-${at}`}
            className="la la-glow"
            style={lv({ d: '6s', delay: `${-(row * 2 + i) * 1.1}s`, lo: 0.6 })}
            x={x + w * at}
            y={top + 22 + row * 13}
            width={w * 0.22}
            height={8}
            rx={1.4}
            fill="#FFF6CF"
          />
        )),
      )}
    </Live>
  );
  return (
    <>
      {defs}
      <GroundShadow cy={106} rx={50} ry={5} />
      <Live move="cross" d="9s" x0="34px" x1="-50px">
        <path
          d="M84 20 a6 6 0 0 1 1 -11 a9 9 0 0 1 17 -1 a7 7 0 0 1 2 12Z"
          fill="#FFFFFF"
          opacity={0.95}
        />
      </Live>
      {house(10, 22, 34, url.a, 'step', '0s')}
      {house(32, 25, 20, url.b, 'bell', '-1.2s')}
      {house(57, 22, 30, url.c, 'point', '-2.4s')}
      {house(79, 27, 26, url.d, 'step', '-3.6s')}
      <path d="M6 94 H112 L106 106 H14Z" fill={url.stone} />
      <path
        d="M22 100 h8 M38 98 h9 M54 101 h8 M70 98 h9 M88 101 h8"
        stroke="#8C84B0"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <path
        d="M41 94 V85 a4 4 0 0 1 8 0 V94Z M88 94 V84 a4.5 4.5 0 0 1 9 0 V94Z M64 94 V86 a4 4 0 0 1 8 0 V94Z M17 94 V86 a4 4 0 0 1 8 0 V94Z"
        fill="#6A3A22"
      />
      <Live move="rock" d="2.8s" amp="9deg" o="0% 0%">
        <path d="M56 70 h7 v7 q0 3 -3.5 3 t-3.5 -3Z" fill="#2F6FE8" />
        <circle cx={59.5} cy={74} r={1.6} fill="#FFFFFF" />
      </Live>
    </>
  );
}

export function Lighthouse() {
  const { defs, url } = usePaints({
    tower: side('#FFFFFF', '#F1F5FB', '#C9D5E6'),
    red: side('#FF8A7A', '#E0453A', '#B02E24'),
    rock: ['#A9B3CC', '#65708F'],
    beam: side('#FFF0A8', '#FFF0A800'),
    lamp: ball('#FFFBE0', '#FFD04D'),
    water: ['#6FB9EE', '#6FB9EE00'],
  });
  return (
    <>
      {defs}
      <Live move="glow" d="3.4s" lo={0.12}>
        <path d="M64 25 L122 4 V46Z" fill={url.beam} />
      </Live>
      <Live move="glow" d="3.4s" delay="-1.7s" lo={0.12}>
        <path d="M64 25 L122 4 V46Z" fill={url.beam} transform="translate(120 0) scale(-1 1)" />
      </Live>
      <Bird
        x={24}
        y={56}
        scale={0.8}
        motion={lv({ d: '8s', x0: '-20px', x1: '90px', y1: '-10px' })}
      />
      <path d="M20 96 Q28 78 48 80 H76 Q96 78 102 96 Z" fill={url.rock} />
      <path d="M50 38 H70 L77 86 H43Z" fill={url.tower} />
      <path d="M48.6 48 H71.4 L73 59 H47Z M45.4 70 H74.6 L76.2 81 H43.8Z" fill={url.red} />
      <rect x={45} y={33} width={30} height={6} rx={2.5} fill="#334155" />
      <rect x={52} y={18} width={16} height={15} rx={2} fill={url.lamp} />
      <path d="M57 18 V33 M63 18 V33" stroke="#334155" strokeWidth={1.4} />
      <path d="M49 19 Q60 4 71 19Z" fill={url.red} />
      <circle cx={60} cy={8} r={2.6} fill="#334155" />
      <path d="M56 86 V80 a4 4 0 0 1 8 0 V86Z" fill="#5B3A22" />
      <Gloss d="M53 40 H57 L51 84 H46Z" opacity={0.8} />
      <MovingWater fill={url.water} y={92} crestY={101} />
    </>
  );
}

/** A church, a mosque or a temple: light falling through coloured glass, of no faith in particular. */
export function Sanctuary() {
  const { defs, url } = usePaints({
    stone: diag('#FFFFFF', '#E4E1F2', '#B4AED2'),
    light: ['#FFE9A8', '#FFE9A800'],
    ray: glow('#FFF3C4'),
  });
  const glass = ['#FF8FA8', '#7CC0FF', '#FFD04D', '#6FDCB4', '#B79BFF', '#FFA45C'];
  return (
    <>
      {defs}
      <GroundShadow cy={108} rx={42} ry={4.5} />
      <path d="M22 106 V56 Q22 14 60 8 Q98 14 98 56 V106Z" fill={url.stone} />
      <path d="M31 100 V57 Q31 24 60 18 Q89 24 89 57 V100Z" fill="#3A3178" />
      {glass.map((c, i) => {
        const [x1, y1] = polar(60, 56, 25, (i / 6) * Math.PI * 2 - Math.PI / 2);
        const [x2, y2] = polar(60, 56, 25, ((i + 1) / 6) * Math.PI * 2 - Math.PI / 2);
        return (
          <path
            key={c}
            className="la la-glow"
            style={lv({ d: '4.2s', delay: `${-i * 0.7}s`, lo: 0.55 })}
            d={`M60 56 L${x1} ${y1} A25 25 0 0 1 ${x2} ${y2}Z`}
            fill={c}
            stroke="#3A3178"
            strokeWidth={2.2}
          />
        );
      })}
      <circle cx={60} cy={56} r={9} fill="#FFF3C4" stroke="#3A3178" strokeWidth={2.2} />
      {[
        [34, '#7CC0FF', '#FFD04D'],
        [47.5, '#FF8FA8', '#6FDCB4'],
        [61, '#FFD04D', '#B79BFF'],
        [74.5, '#6FDCB4', '#FF8FA8'],
      ].map(([x, a, b], i) => (
        <g
          key={i}
          className="la la-glow"
          style={lv({ d: '4.2s', delay: `${-i * 1.05}s`, lo: 0.6 })}
        >
          <rect x={Number(x)} y={84} width={11.5} height={7} fill={String(a)} />
          <rect x={Number(x)} y={92.5} width={11.5} height={7} fill={String(b)} />
        </g>
      ))}
      <Live move="glow" d="5s" lo={0.35}>
        <path d="M36 86 L14 118 H92 L84 86Z" fill={url.light} opacity={0.5} />
      </Live>
      <circle
        className="la la-pulse"
        style={lv({ d: '3.6s', s: 1.2 })}
        cx={60}
        cy={56}
        r={18}
        fill={url.ray}
      />
      <Gloss d="M26 56 Q27 24 54 14 Q36 26 33 54 V98 H26Z" opacity={0.7} />
      <Twinkle x={104} y={26} r={4} delay={-0.7} />
      <Twinkle x={14} y={40} r={3.4} delay={-1.6} />
    </>
  );
}

export function Ruins() {
  const { defs, url } = usePaints({
    stone: side('#FFF6E0', '#F0D9AE', '#C9A56C'),
    top: ['#FFF3D6', '#DDBB82'],
    sun: ball('#FFF3B0', '#FFB547'),
    sand: ['#F7DFA8', '#DDB468'],
  });
  const column = (x: number, y: number, h: number) => (
    <g>
      <rect x={x} y={y} width={13} height={h} fill={url.stone} />
      <path
        d={`M${x + 4} ${y + 2} V${y + h - 1} M${x + 8.5} ${y + 2} V${y + h - 1}`}
        stroke="#B08B52"
        strokeWidth={1.2}
        opacity={0.6}
      />
      <rect x={x - 3} y={y + h - 3} width={19} height={5} rx={1.5} fill={url.top} />
    </g>
  );
  return (
    <>
      {defs}
      <Live move="pulse" d="3.4s" s={1.08}>
        <circle cx={88} cy={28} r={13} fill={url.sun} />
      </Live>
      <ellipse cx={60} cy={99} rx={52} ry={11} fill={url.sand} />
      <path d="M12 92 H108 V99 H12Z" fill={url.top} />
      <path d="M18 85 H102 V92 H18Z" fill={url.stone} />
      {column(24, 42, 44)}
      {column(45, 42, 44)}
      {column(66, 42, 44)}
      {column(87, 62, 24)}
      <rect x={19} y={35} width={65} height={8} rx={1.5} fill={url.top} />
      <path d="M17 35 L50 16 L66 25 L63 28 L72 30 L82 35Z" fill={url.stone} />
      <path d="M85 62 l4 -5 l4 3 l4 -4 l5 6Z" fill={url.top} />
      <path d="M26 86 q-8 -8 -4 -20 q6 4 6 20Z M84 90 q2 -10 9 -11 q-1 8 -9 11Z" fill="#59B77C" />
      <Live move="nod" d="4.6s" amp="10deg" o="0% 100%">
        <path d="M68 97 q6 -7 13 -3 q3 -4 7 -1 q-1 4 -5 4 q-6 5 -15 0Z" fill="#4CC26B" />
        <circle cx={85} cy={93} r={1} fill="#1F2937" />
        <path
          d="M68 97 q-9 1 -13 5"
          stroke="#4CC26B"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <Gloss d="M28 34 L50 20 L54 22 L34 35Z" opacity={0.6} />
    </>
  );
}

/** A botanical garden: a greenhouse, tall flowers and a butterfly. */
export function Garden() {
  const { defs, url } = usePaints({
    glass: diag('#F0FBFF', '#BFE6F5', '#8CCBE4'),
    frame: ['#FFFFFF', '#CFE0EA'],
    grass: ['#9BE69A', '#46AE63'],
    pink: ball('#FFD9E6', '#F0507F'),
    gold: ball('#FFF3B0', '#FFA92E'),
    violet: ball('#E3D6FF', '#8A63E8'),
  });
  const flower = (x: number, y: number, fill: string, s: number, delay: string) => (
    <Live move="rock" d="3.2s" amp="5deg" delay={delay} o="50% 100%">
      <path d={`M${x} ${y} V102`} stroke="#2E9E4F" strokeWidth={3} strokeLinecap="round" />
      <path
        d={`M${x} 92 q-9 -2 -10 -10 q9 0 10 10Z M${x} 88 q9 -2 10 -10 q-9 0 -10 10Z`}
        fill="#4CC26B"
      />
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <ellipse key={a} cy={-8} rx={4.6} ry={7} fill={fill} transform={`rotate(${a})`} />
        ))}
        <circle r={4.6} fill="#FFF0A0" />
      </g>
    </Live>
  );
  return (
    <>
      {defs}
      <ellipse cx={60} cy={102} rx={50} ry={9} fill={url.grass} />
      <path d="M26 100 V52 Q26 20 60 16 Q94 20 94 52 V100Z" fill={url.glass} />
      <path
        d="M36 98 q0 -26 12 -32 q-2 18 -4 32Z M74 98 q0 -34 -8 -42 q-6 20 0 42Z"
        fill="#59B77C"
        opacity={0.6}
      />
      <path
        d="M26 100 V52 Q26 20 60 16 Q94 20 94 52 V100 M60 16 V60 M43 22 V98 M77 22 V98 M26 54 H94 M50 100 V74 Q50 64 60 64 Q70 64 70 74 V100"
        stroke={url.frame}
        strokeWidth={3}
        fill="none"
      />
      <circle cx={60} cy={13} r={3.4} fill="#FFFFFF" />
      <Gloss d="M31 50 Q33 28 50 22 Q38 34 37 60 V80 H31Z" opacity={0.7} />
      {flower(18, 66, url.pink, 1, '0s')}
      {flower(100, 72, url.gold, 0.9, '-1.4s')}
      {flower(86, 86, url.violet, 0.7, '-0.6s')}
      {flower(33, 86, url.gold, 0.66, '-2.2s')}
      <Live move="cross" d="6s" x0="-30px" y0="14px" x1="44px" y1="-20px">
        <g transform="translate(54 40) rotate(16)">
          <Live move="flap" d="0.5s" s={0.4} o="50% 50%">
            <path d="M0 0 Q-9 -11 -11 -2 Q-11 6 0 1Z M0 0 Q9 -11 11 -2 Q11 6 0 1Z" fill="#FF8A3D" />
          </Live>
          <path d="M0 -4 V5" stroke="#5B3A22" strokeWidth={1.8} strokeLinecap="round" />
        </g>
      </Live>
    </>
  );
}

/** A planetarium or a science centre: Saturn with a moon going round. */
export function Planet() {
  const { defs, url } = usePaints({
    sky: ball('#5A4BC0', '#2C2370', '#17123F'),
    saturn: ball('#FFE9B8', '#FFB75E', '#E07F2E'),
    ring: side('#FFD9A0', '#FF9FC0', '#B79BFF'),
    small: ball('#B8F0FF', '#4FB4E8', '#2370B8'),
  });
  return (
    <>
      {defs}
      <circle cx={60} cy={60} r={52} fill={url.sky} />
      <Twinkle x={28} y={30} r={4} fill="#FFF3C4" />
      <Twinkle x={92} y={34} r={3} delay={-1.1} />
      <Twinkle x={84} y={94} r={3.4} fill="#FFD9E6" delay={-0.6} />
      <Twinkle x={26} y={82} r={2.6} delay={-1.8} />
      <Twinkle x={60} y={16} r={2.4} delay={-0.3} />
      <Live move="rock" d="6s" amp="5deg">
        <g transform="rotate(-20 60 60)">
          <path
            d="M18 60 A42 12 0 0 1 102 60"
            stroke={url.ring}
            strokeWidth={7}
            fill="none"
            opacity={0.75}
          />
          <circle cx={60} cy={60} r={25} fill={url.saturn} />
          <path
            d="M37 51 Q60 59 83 51 M35.5 63 Q60 71 84.5 63 M41 74 Q60 80 79 74"
            stroke="#C9651E"
            strokeWidth={3}
            fill="none"
            opacity={0.4}
          />
          <Gloss d="M42 48 Q48 38 60 37 Q50 43 46 56 Q40 54 42 48Z" opacity={0.6} />
          <path
            d="M18 60 A42 12 0 0 0 102 60"
            stroke={url.ring}
            strokeWidth={7}
            fill="none"
            strokeLinecap="round"
          />
        </g>
      </Live>
      <Live move="spin" d="9s" o="50% 50%">
        <circle cx={60} cy={60} r={47} fill="none" />
        <circle cx={98} cy={33} r={7} fill={url.small} />
      </Live>
      <Live move="cross" d="5s" x0="-26px" y0="-14px" x1="40px" y1="22px">
        <path d="M34 20 L46 27" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
      </Live>
    </>
  );
}

export function Telescope() {
  const { defs, url } = usePaints({
    sky: ['#1B2154', '#4B3F98', '#8E6BC0'],
    tube: ['#FFFFFF', '#CAD6EA', '#94A3C4'],
    band: ['#FF9A7E', '#E0453A'],
    leg: ['#64748B', '#26304D'],
    hill: ['#3A6E6A', '#1F4A50'],
  });
  return (
    <>
      {defs}
      <circle cx={60} cy={58} r={52} fill={url.sky} />
      <g fill="#FFFFFF">
        <path
          d="M76 18 L88 26 L98 22 L106 36"
          stroke="#FFFFFF"
          strokeWidth={1}
          fill="none"
          opacity={0.5}
        />
        <Twinkle x={76} y={18} r={4} fill="#FFF3C4" />
        <Twinkle x={88} y={26} r={3} delay={-0.7} />
        <Twinkle x={98} y={22} r={3.6} fill="#CFE4FF" delay={-1.4} />
        <Twinkle x={104} y={38} r={3} delay={-2} />
      </g>
      <Twinkle x={26} y={34} r={3} delay={-0.4} />
      <Twinkle x={44} y={18} r={3.6} fill="#FFF3C4" delay={-1.7} />
      <Twinkle x={18} y={56} r={2.2} delay={-1} />
      <Live move="cross" d="4.6s" x0="24px" y0="-12px" x1="-46px" y1="20px">
        <path d="M66 34 L52 40" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
      </Live>
      <path d="M12.5 80 Q40 66 66 78 T110 72 A52 52 0 0 1 12.5 80Z" fill={url.hill} />
      <path
        d="M52 66 L36 104 M54 66 L72 104 M53 66 V100"
        stroke={url.leg}
        strokeWidth={4.4}
        strokeLinecap="round"
      />
      <Live move="nod" d="6s" amp="-5deg" o="44% 70%">
        <g transform="rotate(-32 54 62)">
          <rect x={36} y={52} width={52} height={18} rx={4} fill={url.tube} />
          <rect x={84} y={49} width={13} height={24} rx={4} fill={url.tube} />
          <rect x={64} y={52} width={6} height={18} fill={url.band} />
          <rect x={26} y={56} width={12} height={10} rx={3} fill={url.leg} />
          <rect x={44} y={45} width={18} height={6} rx={3} fill={url.leg} />
          <Gloss d="M40 54 H82 V57 H40Z" opacity={0.9} />
        </g>
      </Live>
      <circle cx={53} cy={66} r={4.6} fill="#F6C343" />
    </>
  );
}

export function Viewpoint() {
  const { defs, url } = usePaints({
    metal: diag('#8FC3FF', '#3B7BEA', '#1D47AE'),
    post: side('#CBD5E1', '#64748B'),
    lens: ball('#E8FBFF', '#7CD6F5', '#2F86D0'),
    far: ['#C9B8F5', '#9C8AE0'],
    near: ['#8BE0B0', '#3FA673'],
    sun: ball('#FFF6C8', '#FFB547'),
  });
  return (
    <>
      {defs}
      <RoundFade>
        <Live move="pulse" d="3.6s" s={1.1}>
          <circle cx={88} cy={34} r={12} fill={url.sun} />
        </Live>
        <path d="M-4 84 L20 54 L36 70 L58 42 L84 76 L98 62 L124 88 V120 H-4Z" fill={url.far} />
        <path d="M58 42 L68 55 L61 53 L56 58 L49 53Z" fill="#FFFFFF" />
        <path d="M-4 92 Q30 74 62 88 T124 86 V120 H-4Z" fill={url.near} />
      </RoundFade>
      <Live move="cross" d="9s" x0="-30px" x1="50px">
        <path
          d="M22 34 a6 6 0 0 1 1 -11 a9 9 0 0 1 17 -1 a7 7 0 0 1 2 12Z"
          fill="#FFFFFF"
          opacity={0.95}
        />
      </Live>
      <path d="M54 70 H66 L68 102 H52Z" fill={url.post} />
      <rect x={42} y={99} width={36} height={8} rx={4} fill={url.post} />
      <Live move="rock" d="4.6s" amp="6deg" o="50% 90%">
        <path
          d="M32 46 Q32 38 40 38 H80 Q88 38 88 46 V62 Q88 72 78 72 H42 Q32 72 32 62Z"
          fill={url.metal}
        />
        <circle cx={46} cy={55} r={12.5} fill="#FFFFFF" />
        <circle cx={74} cy={55} r={12.5} fill="#FFFFFF" />
        <circle cx={46} cy={55} r={9.5} fill={url.lens} />
        <circle cx={74} cy={55} r={9.5} fill={url.lens} />
        <circle cx={43} cy={51.5} r={2.6} fill="#FFFFFF" />
        <circle cx={71} cy={51.5} r={2.6} fill="#FFFFFF" />
        <path
          d="M55 66 q5 4 10 0"
          stroke="#FFFFFF"
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
        />
        <Gloss d="M38 40 H80 Q84 40 85 43 H35 Q36 40 38 40Z" opacity={0.6} />
      </Live>
      <rect x={57} y={82} width={6} height={9} rx={1.5} fill="#26304D" />
    </>
  );
}

export function Fireworks() {
  const { defs, url } = usePaints({
    sky: ['#171B4A', '#3E3488', '#7A4FA8'],
    town: ['#2B2A66', '#191A42'],
  });
  const burst = (x: number, y: number, r: number, color: string, delay: string, d: string) => (
    <g className="la la-ripple" style={lv({ d, delay, s: 1.25 })}>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        const [x1, y1] = polar(x, y, r * 0.35, a);
        const [x2, y2] = polar(x, y, r * (i % 2 ? 0.8 : 1), a);
        return (
          <g key={i}>
            <path
              d={`M${x1} ${y1} L${x2} ${y2}`}
              stroke={color}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <circle cx={x2} cy={y2} r={i % 2 ? 1.4 : 2} fill="#FFFFFF" />
          </g>
        );
      })}
    </g>
  );
  return (
    <>
      {defs}
      <circle cx={60} cy={60} r={52} fill={url.sky} />
      <Live move="cross" d="2.8s" x0="0px" y0="26px" x1="0px" y1="-26px">
        <path d="M60 74 V84" stroke="#FFE27A" strokeWidth={2.4} strokeLinecap="round" />
      </Live>
      {burst(60, 38, 23, '#FFD04D', '0s', '2.8s')}
      {burst(32, 56, 15, '#FF7FA8', '-1.1s', '2.6s')}
      {burst(90, 58, 16, '#6FE0D0', '-1.9s', '3s')}
      <path
        d="M11 78 H20 V70 H28 V80 H34 V66 L39 60 L44 66 V80 H52 V74 H62 V82 H68 V68 H76 V80 H84 V72 L88 66 L92 72 V80 H101 V76 H109 A52 52 0 0 1 11 78Z"
        fill={url.town}
      />
      {[
        [23, 76],
        [38, 72],
        [56, 80],
        [71, 74],
        [87, 78],
        [96, 86],
        [46, 88],
        [64, 92],
      ].map(([x, y], i) => (
        <rect
          key={i}
          className="la la-glow"
          style={lv({ d: '4s', delay: `${-i * 0.6}s`, lo: 0.4 })}
          x={x}
          y={y}
          width={3}
          height={4}
          rx={0.8}
          fill="#FFE27A"
        />
      ))}
    </>
  );
}
