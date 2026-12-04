'use client';

import type { ThemeId } from '@trip-organizer/shared';
import { cx } from '@/lib/cx';
import { Linear, Radial, seeded, useGradientIds } from './paint';

/**
 * The landscape at the top of a screen, in the theme's own setting
 * (design/: a waterfront town over the water). Drawn in code so it stays
 * sharp on any screen, fades into the page at the bottom, and dims at dusk
 * in dark mode (globals.css, `.scenery`). Decorative.
 */
export function Scenery({ themeId, className }: { themeId: ThemeId; className?: string }) {
  const Scene =
    themeId === 'archipelago' ? Waterfront : themeId === 'winter-aurora' ? Aurora : Hills;
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox="0 0 1200 360"
      preserveAspectRatio="xMidYMax slice"
      className={cx('scenery', className)}
    >
      <Scene />
    </svg>
  );
}

function Cloud({
  x,
  y,
  s = 1,
  opacity = 0.75,
}: {
  x: number;
  y: number;
  s?: number;
  opacity?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#FFFFFF" opacity={opacity}>
      <ellipse cx={0} cy={0} rx={60} ry={14} />
      <ellipse cx={-18} cy={-10} rx={26} ry={16} />
      <ellipse cx={14} cy={-14} rx={30} ry={20} />
    </g>
  );
}

/* ⛵ A pastel waterfront town, islands and the sea. */

const facadeColors = [
  '#F4E4C8',
  '#F1CDAE',
  '#E8AE90',
  '#F3DBA0',
  '#EDBFA2',
  '#F7EBDA',
  '#E2A283',
  '#EFD5B6',
  '#F2E2C4',
];
const roofColors = ['#7FA99A', '#B86A52', '#8C7369', '#6E9A8C', '#A9584A'];

interface Building {
  x: number;
  w: number;
  h: number;
  color: string;
  roof: string;
  gable: boolean;
}

const QUAY = 262;

const town: Building[] = (() => {
  const rand = seeded(11);
  const out: Building[] = [];
  let x = 368;
  while (x < 1210) {
    const w = 26 + Math.round(rand() * 32);
    // Lower near the tower and the spire so they stand out.
    const nearLandmark = Math.abs(x - 805) < 50 || Math.abs(x - 552) < 40;
    const h = Math.round((nearLandmark ? 30 : 42) + rand() * (nearLandmark ? 26 : 58));
    out.push({
      x,
      w,
      h,
      color: facadeColors[Math.floor(rand() * facadeColors.length)]!,
      roof: roofColors[Math.floor(rand() * roofColors.length)]!,
      gable: rand() < 0.42,
    });
    x += w - 1;
  }
  return out;
})();

const trees = (() => {
  const rand = seeded(5);
  const out: { x: number; r: number; c: string }[] = [];
  for (let x = 380; x < 1200; x += 18 + rand() * 40) {
    if (rand() < 0.35) continue;
    out.push({ x, r: 8 + rand() * 9, c: rand() < 0.5 ? '#8CC084' : '#6BAA6C' });
  }
  return out;
})();

function Waterfront() {
  const { ids, url } = useGradientIds([
    'sun',
    'water',
    'windows',
    'city',
    'fade',
    'brick',
    'copper',
  ] as const);
  return (
    <>
      <defs>
        <Radial
          id={ids.sun}
          stops={[
            [0, '#FFF3DC', 0.9],
            [1, '#FFF3DC', 0],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#AFCFEC'],
            [0.45, '#CFE1F3'],
            [1, '#E6EFF8', 0],
          ]}
        />
        <Linear
          id={ids.brick}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#D57D5C'],
            [1, '#B4583D'],
          ]}
        />
        <Linear
          id={ids.copper}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#8FC0AE'],
            [1, '#5E8C7A'],
          ]}
        />
        <pattern id={ids.windows} width={11} height={14} patternUnits="userSpaceOnUse">
          <rect x={3} y={3} width={4.5} height={7} rx={1} fill="#6F7FA6" opacity={0.42} />
        </pattern>
        <Linear
          id={ids.fade}
          stops={[
            [0, '#FFFFFF'],
            [0.78, '#FFFFFF'],
            [1, '#FFFFFF', 0],
          ]}
        />
        <mask id={`${ids.fade}-m`}>
          <rect width={1200} height={360} fill={url.fade} />
        </mask>
      </defs>
      <g mask={`url(#${ids.fade}-m)`}>
        <circle cx={980} cy={120} r={190} fill={url.sun} />
        <Cloud x={190} y={70} s={1.3} />
        <Cloud x={560} y={46} s={0.9} opacity={0.6} />
        <Cloud x={1090} y={84} s={1.1} opacity={0.7} />
        {/* Far hills and a pale skyline for depth. */}
        <path
          d="M0 262 Q110 210 250 232 Q330 214 430 238 L430 262Z"
          fill="#BCD0E8"
          opacity={0.85}
        />
        <path
          d="M760 262 Q860 200 1000 214 Q1110 206 1200 226 V262Z"
          fill="#C9D7EA"
          opacity={0.8}
        />
        <path
          d="M400 262 V214 h30 v-12 h24 v20 h40 v-30 h22 v26 h46 v-18 h28 v30 h60 v-22 h34 v16 h50 v-26 h30 v34 h70 v-20 h40 v14 h60 V262Z"
          fill="#D7DFEC"
        />
        <g id={ids.city}>
          {/* The tower and the spires stand behind the front row. */}
          <rect x={800} y={124} width={30} height={138} fill={url.brick} />
          <rect x={794} y={116} width={42} height={10} rx={2} fill="#B4583D" />
          <path d="M804 116 L815 86 L826 116Z" fill={url.copper} />
          <circle cx={815} cy={82} r={4} fill="#E8C46A" />
          {[134, 152].map((y) => (
            <rect
              key={y}
              x={809}
              y={y}
              width={12}
              height={10}
              rx={5}
              fill="#7D3A28"
              opacity={0.55}
            />
          ))}
          <rect x={545} y={186} width={16} height={76} fill="#E9D7BE" />
          <path d="M541 188 L553 128 L565 188Z" fill={url.copper} />
          <path d="M1036 262 V176 h44 V262Z" fill="#F1DFC4" />
          <path d="M1030 178 Q1058 136 1086 178Z" fill={url.copper} />
          <rect x={1055} y={124} width={6} height={14} fill="#5E8C7A" />
          {town.map((b) => (
            <g key={b.x}>
              <rect x={b.x} y={QUAY - b.h} width={b.w} height={b.h} fill={b.color} />
              <rect
                x={b.x + 2}
                y={QUAY - b.h + 8}
                width={b.w - 4}
                height={b.h - 14}
                fill={url.windows}
              />
              {b.gable ? (
                <path
                  d={`M${b.x - 2} ${QUAY - b.h} L${b.x + b.w / 2} ${QUAY - b.h - b.w * 0.45} L${b.x + b.w + 2} ${QUAY - b.h}Z`}
                  fill={b.roof}
                />
              ) : (
                <rect
                  x={b.x - 1}
                  y={QUAY - b.h - 5}
                  width={b.w + 2}
                  height={6}
                  rx={1}
                  fill={b.roof}
                />
              )}
            </g>
          ))}
          {trees.map((t) => (
            <circle key={t.x} cx={t.x} cy={QUAY - t.r * 0.7} r={t.r} fill={t.c} />
          ))}
          <rect x={360} y={QUAY} width={840} height={5} fill="#CDBFA8" />
          {/* An island with pines and a red cottage. */}
          <path d="M30 266 Q80 240 140 242 Q210 232 262 246 Q306 254 334 266Z" fill="#86B57F" />
          <path
            d="M60 252 L72 214 L84 252Z M86 248 L100 202 L114 248Z M230 250 L240 220 L250 250Z"
            fill="#4E8A5E"
          />
          <rect x={150} y={226} width={34} height={22} fill="#C8473A" />
          <path d="M146 228 L167 210 L188 228Z" fill="#5B4A44" />
          <rect x={156} y={232} width={7} height={8} fill="#FFFFFF" />
          <rect x={171} y={234} width={7} height={14} fill="#FFFFFF" />
          <rect x={196} y={256} width={50} height={4} fill="#A88F72" />
        </g>
        <rect x={0} y={QUAY + 4} width={1200} height={100} fill={url.water} />
        <use href={`#${ids.city}`} transform="translate(0 397) scale(1 -0.5)" opacity={0.2} />
        <g stroke="#FFFFFF" strokeLinecap="round" opacity={0.7}>
          <path
            d="M120 290 h60 M460 300 h90 M700 286 h50 M880 306 h80 M1040 292 h60"
            strokeWidth={2}
          />
          <path d="M260 316 h40 M600 322 h70 M980 324 h46" strokeWidth={1.5} />
        </g>
        {/* A ferry crossing. */}
        <g transform="translate(286 284)">
          <path d="M0 10 H60 L54 20 Q30 24 6 20Z" fill="#3B6FD8" />
          <rect x={12} y={2} width={34} height={9} rx={2} fill="#FFFFFF" />
          <rect x={30} y={-6} width={6} height={8} fill="#F5B700" />
        </g>
      </g>
    </>
  );
}

/* 🌌 Snowy fells under the northern lights. */

const stars = (() => {
  const rand = seeded(3);
  return Array.from({ length: 46 }, () => ({
    x: Math.round(rand() * 1200),
    y: Math.round(rand() * 170),
    r: 0.8 + rand() * 1.6,
  }));
})();

const pines = (() => {
  const rand = seeded(9);
  const out: { x: number; h: number }[] = [];
  for (let x = 20; x < 1200; x += 14 + rand() * 30) {
    if (x > 600 && x < 820) continue;
    if (rand() < 0.3) continue;
    out.push({ x, h: 26 + rand() * 34 });
  }
  return out;
})();

function Aurora() {
  const { ids, url } = useGradientIds([
    'green',
    'violet',
    'far',
    'near',
    'snow',
    'fade',
    'glow',
  ] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.green}
          stops={[
            [0, '#3CF2B5', 0],
            [0.5, '#3CF2B5', 0.55],
            [1, '#6C7CFF', 0],
          ]}
        />
        <Linear
          id={ids.violet}
          stops={[
            [0, '#C46BFF', 0],
            [0.5, '#C46BFF', 0.45],
            [1, '#6C7CFF', 0],
          ]}
        />
        <Linear
          id={ids.far}
          stops={[
            [0, '#C9D0F4'],
            [1, '#AEB8E8'],
          ]}
        />
        <Linear
          id={ids.near}
          stops={[
            [0, '#9AA7DD'],
            [1, '#7E8CCB'],
          ]}
        />
        <Linear
          id={ids.snow}
          stops={[
            [0, '#FFFFFF'],
            [1, '#EAF0FF'],
          ]}
        />
        <Radial
          id={ids.glow}
          stops={[
            [0, '#FFD27A', 0.9],
            [1, '#FFD27A', 0],
          ]}
        />
        <Linear
          id={ids.fade}
          stops={[
            [0, '#FFFFFF'],
            [0.8, '#FFFFFF'],
            [1, '#FFFFFF', 0],
          ]}
        />
        <mask id={`${ids.fade}-m`}>
          <rect width={1200} height={360} fill={url.fade} />
        </mask>
      </defs>
      <g mask={`url(#${ids.fade}-m)`}>
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" opacity={0.75} />
        ))}
        <path
          d="M0 120 C200 30 420 150 620 80 S1000 40 1200 100 L1200 170 C1000 110 820 200 620 140 S220 100 0 180Z"
          fill={url.green}
        />
        <path
          d="M0 70 C260 10 460 110 700 50 S1040 20 1200 60 L1200 110 C1020 70 860 140 700 100 S260 60 0 120Z"
          fill={url.violet}
        />
        <path
          d="M0 250 L120 168 L210 220 L330 140 L450 226 L560 176 L700 236 L820 156 L950 222 L1060 170 L1200 232 V262 H0Z"
          fill={url.far}
        />
        <path
          d="M330 140 L360 160 L344 166 L330 156 L314 168 L304 158Z M820 156 L852 178 L836 182 L820 172 L804 182 L792 176Z M120 168 L146 186 L132 188 L120 180 L108 190 L98 184Z M1060 170 L1086 188 L1072 190 L1060 182 L1048 190 L1040 186Z"
          fill="#FFFFFF"
        />
        <path
          d="M0 262 L90 214 L200 252 L300 206 L420 262Z M760 262 L880 210 L980 250 L1080 204 L1200 254 V262Z"
          fill={url.near}
        />
        <path
          d="M300 206 L322 218 L300 224 L284 216Z M1080 204 L1100 214 L1082 220 L1066 214Z"
          fill="#FFFFFF"
        />
        {pines.map((p) => (
          <path
            key={p.x}
            d={`M${p.x - p.h * 0.32} 266 L${p.x} ${266 - p.h} L${p.x + p.h * 0.32} 266Z`}
            fill="#2F5868"
          />
        ))}
        <g transform="translate(680 222)">
          <circle cx={30} cy={26} r={46} fill={url.glow} />
          <rect x={6} y={16} width={52} height={30} fill="#9C5540" />
          <path d="M0 18 L32 -6 L64 18Z" fill="#FFFFFF" />
          <rect x={16} y={24} width={12} height={10} rx={1.5} fill="#FFD27A" />
          <rect x={36} y={24} width={10} height={22} rx={1.5} fill="#5B3427" />
          <rect x={44} y={-6} width={8} height={14} fill="#7A4434" />
        </g>
        <path d="M0 266 Q200 252 420 262 T820 258 T1200 262 V360 H0Z" fill={url.snow} />
      </g>
    </>
  );
}

/* 🧭 Rolling hills, a winding road and a balloon: setting off somewhere. */

function Hills() {
  const { ids, url } = useGradientIds(['balloon', 'back', 'mid', 'front', 'fade', 'sun'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.balloon}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFC36B'],
            [0.5, '#FF8A5B'],
            [1, '#E8577A'],
          ]}
        />
        <Linear
          id={ids.back}
          stops={[
            [0, '#C7D1F6'],
            [1, '#B6C3F0'],
          ]}
        />
        <Linear
          id={ids.mid}
          stops={[
            [0, '#F6D7C6'],
            [1, '#EFC3AE'],
          ]}
        />
        <Linear
          id={ids.front}
          stops={[
            [0, '#CFE8D2'],
            [1, '#B4DCBB'],
          ]}
        />
        <Radial
          id={ids.sun}
          stops={[
            [0, '#FFF1DC', 0.95],
            [1, '#FFF1DC', 0],
          ]}
        />
        <Linear
          id={ids.fade}
          stops={[
            [0, '#FFFFFF'],
            [0.8, '#FFFFFF'],
            [1, '#FFFFFF', 0],
          ]}
        />
        <mask id={`${ids.fade}-m`}>
          <rect width={1200} height={360} fill={url.fade} />
        </mask>
      </defs>
      <g mask={`url(#${ids.fade}-m)`}>
        <circle cx={300} cy={150} r={180} fill={url.sun} />
        <Cloud x={160} y={80} s={1.2} />
        <Cloud x={700} y={60} s={0.9} opacity={0.65} />
        <Cloud x={1080} y={110} s={1.2} opacity={0.7} />
        <path
          d="M640 70 C700 64 760 88 812 70"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeDasharray="2 10"
          strokeLinecap="round"
          fill="none"
          opacity={0.9}
        />
        <g transform="translate(900 70)">
          <path d="M0 0 C-34 0 -40 40 -14 66 L14 66 C40 40 34 0 0 0Z" fill={url.balloon} />
          <path d="M0 0 C-12 0 -14 40 -5 66 L5 66 C14 40 12 0 0 0Z" fill="#FFFFFF" opacity={0.35} />
          <path d="M-12 66 L-7 80 M12 66 L7 80" stroke="#8C6A5A" strokeWidth={1.6} />
          <rect x={-8} y={80} width={16} height={11} rx={2} fill="#A9785F" />
        </g>
        <path
          d="M0 250 Q160 170 340 214 Q520 250 700 196 Q900 150 1200 212 V300 H0Z"
          fill={url.back}
        />
        <path
          d="M0 278 Q200 220 420 252 Q640 284 860 236 Q1040 204 1200 246 V320 H0Z"
          fill={url.mid}
        />
        <path
          d="M0 300 Q240 262 480 286 Q760 312 1000 274 Q1110 258 1200 270 V360 H0Z"
          fill={url.front}
        />
        <path
          d="M560 360 C600 320 520 300 600 282 C680 266 760 274 820 262"
          stroke="#FFF7EC"
          strokeWidth={14}
          strokeLinecap="round"
          fill="none"
        />
        {[
          [140, 262, 16],
          [176, 266, 11],
          [1010, 248, 15],
          [1046, 254, 10],
          [760, 286, 12],
        ].map(([x, y, r]) => (
          <g key={x}>
            <rect x={x! - 2} y={y!} width={4} height={r! * 0.9} fill="#8A6B55" />
            <circle cx={x} cy={y} r={r} fill="#7DBB86" />
          </g>
        ))}
      </g>
    </>
  );
}
