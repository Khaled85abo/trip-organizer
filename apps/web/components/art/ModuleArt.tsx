'use client';

export {
  activityArt,
  activityTone,
  artKinds,
  artTone,
  moduleArtKind,
  moduleTone,
  type ArtKind,
  type BubbleTone,
} from './kinds';

import { Suspense, useRef, type ComponentType } from 'react';
import type { ModuleType } from '@trip-organizer/shared';
import { moduleArtKind, type ArtKind } from './kinds';
import { Eyes, Gloss, GroundShadow, Linear, Live, lv, Radial, useGradientIds } from './paint';
import { Bird, MovingWater, SpeedLines, Steam, Twinkle, Wheel } from './parts';
import { packedArt } from './packs';
import { useOnScreen } from './useOnScreen';
import { Coffee, Dinner, Grill } from './live/food';
import { Aquarium, Concert, Ferris, Museum, Sauna, Spa, Zoo } from './live/experiences';
import { Aurora, Beach, Birdwatching, Campfire, Hiking, Kayak, Walk } from './live/outdoors';
import { Care, Chat, Hotel, Megaphone, Party, Shopping, Workshop } from './live/together';
import { Bike, CableCar, Taxi, Tram } from './live/travel';
import { Castle, Cinema, Drinks, Picnic, Theatre, Wine } from './live/leisure';
import { Bowling, Fishing, Golf, PlusArt, Ski, Sports } from './live/active';

/**
 * Illustrated module icons: soft, glossy objects in the style of design/
 * (binoculars, a salmon plate, a bus). Decorative: the module's name is
 * always shown next to them, so they are aria-hidden.
 */

export function ModuleArt({
  type,
  config,
  kind,
  live = false,
  className,
}: {
  type?: ModuleType;
  config?: Record<string, unknown>;
  kind?: ArtKind;
  /**
   * Live art: the boat sails, the birds fly, the giraffe nods. On while the
   * art is on screen; reduced motion keeps it still (styles/live-art.css).
   */
  live?: boolean;
  className?: string;
}) {
  const art = kind ?? (type ? moduleArtKind(type, config) : 'sparkles');
  const Component = artComponents[art] ?? artComponents.sparkles;
  const ref = useRef<SVGSVGElement>(null);
  const onScreen = useOnScreen(ref, live);
  return (
    <svg
      ref={ref}
      viewBox="0 0 120 120"
      aria-hidden
      focusable="false"
      className={className}
      data-art={art}
      data-live={live ? (onScreen ? 'on' : 'off') : undefined}
    >
      <Suspense fallback={null}>
        <Component />
      </Suspense>
    </svg>
  );
}

function Meal() {
  const { ids, url } = useGradientIds([
    'plate',
    'well',
    'salmon',
    'salmonSide',
    'leaf',
    'tomato',
    'lemon',
  ] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.plate}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D9E0EA'],
          ]}
        />
        <Linear
          id={ids.well}
          stops={[
            [0, '#E9EDF3'],
            [1, '#FAFBFD'],
          ]}
        />
        <Linear
          id={ids.salmon}
          x1={0.2}
          y1={0}
          x2={0.8}
          y2={1}
          stops={[
            [0, '#FFB08A'],
            [0.55, '#FF8155'],
            [1, '#EE5F33'],
          ]}
        />
        <Linear
          id={ids.salmonSide}
          stops={[
            [0, '#E2582F'],
            [1, '#C2441F'],
          ]}
        />
        <Linear
          id={ids.leaf}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#7FD36E'],
            [1, '#2E9E4F'],
          ]}
        />
        <Radial
          id={ids.tomato}
          cx={0.35}
          cy={0.3}
          r={0.75}
          stops={[
            [0, '#FF8A7A'],
            [0.6, '#F0453A'],
            [1, '#C42A22'],
          ]}
        />
        <Radial
          id={ids.lemon}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#FFF7B8'],
            [0.7, '#FFE04A'],
            [1, '#F5B800'],
          ]}
        />
      </defs>
      <GroundShadow cy={99} rx={46} ry={7} />
      <ellipse cx={60} cy={76} rx={52} ry={24} fill={url.plate} />
      <ellipse cx={60} cy={74} rx={40} ry={17} fill={url.well} />
      <path
        d="M14 72 C20 58 100 58 106 72"
        stroke="#FFFFFF"
        strokeWidth={2}
        fill="none"
        opacity={0.9}
      />
      <path d="M22 70 C26 56 42 52 50 58 C42 66 32 72 22 70Z" fill={url.leaf} />
      <path d="M74 52 C82 42 98 44 102 56 C92 60 82 60 74 52Z" fill={url.leaf} />
      <path
        d="M84 58 C88 50 98 50 100 58"
        stroke="#FFFFFF"
        strokeOpacity={0.4}
        strokeWidth={1.5}
        fill="none"
      />
      <circle cx={30} cy={70} r={8.5} fill={url.tomato} />
      <circle cx={41} cy={81} r={7.5} fill={url.tomato} />
      <path
        d="M27 63 l3 3 l3 -3 M38 75 l3 2.5 l3 -2.5"
        stroke="#2E9E4F"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <circle cx={27.5} cy={67.5} r={2.2} fill="#FFFFFF" opacity={0.7} />
      <path
        d="M38 66 C38 77 48 84 62 85 C78 85 92 77 92 64 L92 60 C92 71 78 79 62 79 C48 79 38 72 38 64Z"
        fill={url.salmonSide}
      />
      <path
        d="M38 64 C38 52 52 45 68 45 C82 45 92 50 92 60 C92 71 78 79 62 79 C48 79 38 72 38 64Z"
        fill={url.salmon}
      />
      <path
        d="M46 55 l10 19 M57 50 l12 24 M69 48 l11 22 M80 51 l8 14"
        stroke="#B93E1B"
        strokeWidth={3.4}
        strokeLinecap="round"
        opacity={0.75}
      />
      <path
        d="M44 62 C52 58 60 60 66 66 M60 52 C68 50 76 54 80 60"
        stroke="#FFD4BE"
        strokeWidth={1.6}
        strokeLinecap="round"
        fill="none"
        opacity={0.65}
      />
      <Gloss d="M50 50 C58 46 70 46 78 48 C70 49 60 51 52 55Z" opacity={0.5} />
      <ellipse cx={86} cy={78} rx={13} ry={10} fill="#F2B705" />
      <ellipse cx={86} cy={77} rx={11} ry={8.4} fill={url.lemon} />
      <path
        d="M86 77 l0 -7 M86 77 l7 -3 M86 77 l7 4 M86 77 l-7 4 M86 77 l-7 -3 M86 77 l0 7"
        stroke="#FFFBE0"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <Steam xs={[52, 64, 76]} y={40} />
    </>
  );
}

function Bus() {
  const { ids, url } = useGradientIds(['body', 'glass', 'roof'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          stops={[
            [0, '#6DB8FF'],
            [0.6, '#3B82F6'],
            [1, '#2459D6'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#2B4BB0'],
            [0.5, '#1E3A8A'],
            [1, '#33509E'],
          ]}
        />
        <Linear
          id={ids.roof}
          stops={[
            [0, '#BFE0FF'],
            [1, '#7DBBFF'],
          ]}
        />
      </defs>
      <GroundShadow cy={100} rx={48} ry={6.5} />
      <SpeedLines x={2} ys={[46, 58, 70]} />
      <g className="la la-bob" style={lv({ d: '0.45s', amp: '-1.2px' })}>
        <rect x={16} y={26} width={90} height={10} rx={5} fill={url.roof} />
        <rect x={12} y={30} width={98} height={58} rx={15} fill={url.body} />
        <rect x={13} y={40} width={12} height={28} rx={5} fill={url.glass} />
        {[29, 49, 69, 89].map((x) => (
          <rect key={x} x={x} y={40} width={17} height={22} rx={4.5} fill={url.glass} />
        ))}
        <path
          d="M31 42 l6 0 l-8 18 l-2 0Z M51 42 l6 0 l-8 18 l-2 0Z M71 42 l6 0 l-8 18 l-2 0Z M91 42 l6 0 l-8 18 l-2 0Z"
          fill="#FFFFFF"
          opacity={0.28}
        />
        <path d="M15 43 l4 0 l-4 12Z" fill="#FFFFFF" opacity={0.35} />
        <rect x={12} y={66} width={98} height={5} fill="#FFFFFF" opacity={0.9} />
        <rect x={12} y={80} width={98} height={8} rx={4} fill="#1E3A8A" opacity={0.85} />
        <circle cx={18} cy={75} r={3.4} fill="#FFE27A" />
        <rect x={103} y={73} width={4} height={5} rx={1.5} fill="#FF7A6B" />
        <Gloss d="M24 32 H98 Q104 32 105 36 H17 Q18 32 24 32Z" opacity={0.45} />
      </g>
      <Wheel cx={34} cy={88} />
      <Wheel cx={88} cy={88} />
    </>
  );
}

function Train() {
  const { ids, url } = useGradientIds(['body', 'glass'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#5FD4E3'],
            [0.6, '#22A6BF'],
            [1, '#157D99'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#2B4BB0'],
            [1, '#172C6E'],
          ]}
        />
      </defs>
      <path
        d="M30 104 L44 86 M90 104 L76 86"
        stroke="#94A3B8"
        strokeWidth={3}
        strokeLinecap="round"
      />
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          className="la la-cross"
          style={lv({
            d: '0.9s',
            delay: `${-i * 0.3}s`,
            x0: '0px',
            y0: '-6px',
            x1: '0px',
            y1: '8px',
          })}
          d="M38 99 H82"
          stroke="#CBD5E1"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      ))}
      <g className="la la-rock" style={lv({ d: '1.6s', amp: '1.2deg', o: '50% 100%' })}>
        <rect x={28} y={16} width={64} height={74} rx={20} fill={url.body} />
        <rect x={36} y={26} width={48} height={28} rx={9} fill={url.glass} />
        <path d="M40 30 l10 0 l-12 20 l-2 -2Z" fill="#FFFFFF" opacity={0.3} />
        <rect x={28} y={60} width={64} height={5} fill="#FFFFFF" opacity={0.85} />
        <circle cx={41} cy={74} r={5.5} fill="#FFE27A" />
        <circle cx={79} cy={74} r={5.5} fill="#FFE27A" />
        <circle
          className="la la-pulse"
          style={lv({ d: '1.4s', s: 1.45 })}
          cx={41}
          cy={74}
          r={9}
          fill="#FFE27A"
          opacity={0.3}
        />
        <circle
          className="la la-pulse"
          style={lv({ d: '1.4s', s: 1.45 })}
          cx={79}
          cy={74}
          r={9}
          fill="#FFE27A"
          opacity={0.3}
        />
        <rect x={50} y={70} width={20} height={8} rx={4} fill="#0F4C5C" opacity={0.6} />
        <rect x={32} y={84} width={56} height={8} rx={4} fill="#1F2937" />
        <Gloss d="M40 19 H80 Q88 19 90 26 H30 Q32 19 40 19Z" opacity={0.4} />
      </g>
    </>
  );
}

function Ferry() {
  const { ids, url } = useGradientIds(['hull', 'deck', 'water'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.hull}
          stops={[
            [0, '#FF6B5A'],
            [1, '#C9372B'],
          ]}
        />
        <Linear
          id={ids.deck}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE5F0'],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#7CC3F0'],
            [1, '#7CC3F0', 0],
          ]}
        />
      </defs>
      <Bird
        x={92}
        y={18}
        scale={0.8}
        motion={lv({ d: '7s', x0: '30px', x1: '-80px', y1: '6px' })}
      />
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          className="la la-rise"
          style={lv({ d: '2.6s', delay: `${-i * 0.85}s`, amp: '-16px', s: 1.6 })}
          cx={64 - i * 2}
          cy={18}
          r={4}
          fill="#FFFFFF"
          opacity={0.85}
        />
      ))}
      <g className="la la-bob" style={lv({ d: '3.2s', amp: '-2.5px' })}>
        <g className="la la-rock" style={lv({ d: '4.4s', amp: '2deg', o: '50% 90%' })}>
          <rect x={60} y={24} width={11} height={16} rx={2} fill="#F5B700" />
          <rect x={60} y={24} width={11} height={4} rx={1.5} fill="#1F2937" />
          <rect x={38} y={38} width={36} height={14} rx={4} fill={url.deck} />
          <rect x={26} y={50} width={64} height={20} rx={5} fill={url.deck} />
          {[42, 52, 62].map((x) => (
            <rect key={x} x={x} y={42} width={7} height={5} rx={1.5} fill="#3B6FD8" />
          ))}
          {[31, 41, 51, 61, 71, 81].map((x) => (
            <rect key={x} x={x} y={56} width={6} height={7} rx={1.8} fill="#3B6FD8" />
          ))}
          <path d="M10 70 H110 L98 90 Q60 97 22 90Z" fill={url.hull} />
          <rect x={10} y={70} width={100} height={5} fill="#FFFFFF" />
          <Gloss d="M30 52 H86 Q89 52 89 55 H27 Q27 52 30 52Z" opacity={0.6} />
        </g>
      </g>
      <MovingWater fill={url.water} y={90} crestY={100} />
    </>
  );
}

function Sailboat() {
  const { ids, url } = useGradientIds(['sail', 'jib', 'hull', 'water'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.sail}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D8E2EF'],
          ]}
        />
        <Linear
          id={ids.jib}
          x1={1}
          y1={0}
          x2={0}
          y2={1}
          stops={[
            [0, '#FFD27A'],
            [1, '#FF8A2A'],
          ]}
        />
        <Linear
          id={ids.hull}
          stops={[
            [0, '#3B82F6'],
            [1, '#1E4FB8'],
          ]}
        />
        <Linear
          id={ids.water}
          stops={[
            [0, '#7CC3F0'],
            [1, '#7CC3F0', 0],
          ]}
        />
      </defs>
      <Bird
        x={28}
        y={22}
        scale={0.75}
        motion={lv({ d: '8s', x0: '-30px', x1: '90px', y1: '-8px' })}
      />
      <g className="la la-bob" style={lv({ d: '3s', amp: '-3px' })}>
        <g className="la la-rock" style={lv({ d: '3.6s', amp: '3.5deg', o: '50% 95%' })}>
          <rect x={60} y={14} width={3.4} height={64} rx={1.5} fill="#8B5E3C" />
          <g className="la la-billow" style={lv({ d: '2.8s', s: 1.07, o: '0% 50%' })}>
            <path d="M64 18 L64 74 L98 74Z" fill={url.sail} />
            <path d="M64 30 L88 66 M64 46 L80 70" stroke="#C9D5E6" strokeWidth={1.2} />
            <Gloss d="M66 24 L70 30 L70 66 L66 66Z" opacity={0.6} />
          </g>
          <path
            className="la la-billow"
            style={lv({ d: '2.8s', delay: '-0.6s', s: 1.08, o: '100% 50%' })}
            d="M58 24 L58 74 L26 74Z"
            fill={url.jib}
          />
          <path
            className="la la-wave"
            style={lv({ d: '0.8s', amp: '-14deg', o: '0% 50%' })}
            d="M63 14 L74 18 L63 22Z"
            fill="#F0453A"
          />
          <path d="M18 78 H104 L92 92 Q60 97 28 92Z" fill={url.hull} />
          <rect x={18} y={78} width={86} height={4} fill="#FFFFFF" opacity={0.9} />
        </g>
      </g>
      <MovingWater fill={url.water} y={91} crestY={101} />
    </>
  );
}

function Plane() {
  const { ids, url } = useGradientIds(['body', 'wing'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D3DCE9'],
          ]}
        />
        <Linear
          id={ids.wing}
          stops={[
            [0, '#4F8EF7'],
            [1, '#1E4FB8'],
          ]}
        />
      </defs>
      <g
        className="la la-cross"
        style={lv({ d: '5s', x0: '70px', x1: '-70px' })}
        fill="#FFFFFF"
        opacity={0.9}
      >
        <circle cx={22} cy={86} r={9} />
        <circle cx={33} cy={82} r={11} />
        <circle cx={45} cy={88} r={8} />
        <rect x={16} y={86} width={36} height={10} rx={5} />
      </g>
      <g
        className="la la-cross"
        style={lv({ d: '5s', delay: '-2.5s', x0: '50px', x1: '-110px' })}
        fill="#FFFFFF"
        opacity={0.9}
      >
        <circle cx={92} cy={34} r={7} />
        <circle cx={101} cy={31} r={8} />
        <rect x={86} y={33} width={24} height={8} rx={4} />
      </g>
      <g className="la la-bob" style={lv({ d: '2.6s', amp: '-4px' })}>
        <g transform="rotate(-18 60 60)">
          <path d="M40 58 L30 34 L39 34 L56 56Z" fill={url.wing} />
          <path d="M54 66 L78 66 L62 96 L52 96Z" fill={url.wing} />
          <path d="M54 56 L74 56 L62 36 L54 36Z" fill={url.wing} opacity={0.8} />
          <rect x={20} y={52} width={88} height={18} rx={9} fill={url.body} />
          <path d="M96 54 Q104 55 106 61 L96 61Z" fill="#1E3A8A" />
          {[44, 54, 64, 74, 84].map((x) => (
            <circle key={x} cx={x} cy={59} r={2.2} fill="#3B6FD8" />
          ))}
          <Gloss d="M26 54 H100 Q104 54 105 57 H22 Q23 54 26 54Z" opacity={0.8} />
        </g>
      </g>
    </>
  );
}

function Car() {
  const { ids, url } = useGradientIds(['body', 'glass'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          stops={[
            [0, '#FF8A7A'],
            [0.6, '#F0503F'],
            [1, '#C93A2E'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#CDEBFF'],
            [1, '#6FA8E8'],
          ]}
        />
      </defs>
      <GroundShadow cy={96} rx={46} ry={6} />
      <SpeedLines x={0} ys={[52, 64, 76]} />
      <g className="la la-bob" style={lv({ d: '0.4s', amp: '-1px' })}>
        <path
          d="M12 76 Q12 64 24 62 L36 60 L46 44 Q50 40 58 40 L80 40 Q88 40 92 46 L102 60 Q110 62 110 72 L110 80 Q110 84 106 84 L16 84 Q12 84 12 80Z"
          fill={url.body}
        />
        <path d="M48 47 Q51 44 56 44 L66 44 L66 59 L40 59Z" fill={url.glass} />
        <path d="M70 44 L80 44 Q86 44 89 49 L95 59 L70 59Z" fill={url.glass} />
        <Gloss d="M50 46 l6 0 l-8 12 l-4 0Z" opacity={0.5} />
        <rect x={104} y={66} width={6} height={5} rx={2} fill="#FFE27A" />
        <rect x={12} y={66} width={5} height={5} rx={2} fill="#FFB3A8" />
        <Gloss d="M28 64 H98 Q102 64 103 67 H24 Q25 64 28 64Z" opacity={0.4} />
      </g>
      <Wheel cx={34} cy={84} />
      <Wheel cx={88} cy={84} />
    </>
  );
}

function Binoculars() {
  const { ids, url } = useGradientIds(['barrel', 'rim', 'lens', 'cup', 'lensClip'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.barrel}
          x1={0}
          y1={0}
          x2={1}
          y2={0}
          stops={[
            [0, '#5266E0'],
            [0.5, '#34449F'],
            [1, '#26337E'],
          ]}
        />
        <Linear
          id={ids.rim}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#7C8CF8'],
            [0.5, '#3E4FBF'],
            [1, '#8B5CF6'],
          ]}
        />
        <Radial
          id={ids.lens}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#D6FAFF'],
            [0.35, '#7FD8F7'],
            [0.75, '#2A8FD0'],
            [1, '#164F8F'],
          ]}
        />
        <Linear
          id={ids.cup}
          stops={[
            [0, '#3A4699'],
            [1, '#1B2366'],
          ]}
        />
      </defs>
      <clipPath id={ids.lensClip}>
        <circle cx={38} cy={78} r={15.5} />
        <circle cx={82} cy={78} r={15.5} />
      </clipPath>
      <GroundShadow cy={104} rx={42} ry={6} />
      <g className="la la-rock" style={lv({ d: '5s', amp: '3deg', o: '50% 80%' })}>
        <rect x={21} y={24} width={34} height={52} rx={15} fill={url.barrel} />
        <rect x={65} y={24} width={34} height={52} rx={15} fill={url.barrel} />
        <ellipse cx={38} cy={26} rx={13} ry={6} fill={url.cup} />
        <ellipse cx={82} cy={26} rx={13} ry={6} fill={url.cup} />
        <rect x={51} y={36} width={18} height={20} rx={7} fill="#2B3A9E" />
        <rect x={54} y={28} width={12} height={12} rx={4} fill="#7C8CF8" />
        <path d="M56 30 v8 M60 30 v8 M64 30 v8" stroke="#3E4FBF" strokeWidth={1.4} />
        <Gloss d="M26 32 Q28 28 32 28 L32 64 Q28 64 26 60Z" opacity={0.3} />
        <Gloss d="M70 32 Q72 28 76 28 L76 64 Q72 64 70 60Z" opacity={0.3} />
        {[38, 82].map((x) => (
          <g key={x}>
            <circle cx={x} cy={78} r={21} fill={url.rim} />
            <circle cx={x} cy={78} r={15.5} fill={url.lens} />
            <path
              d={`M${x - 10} ${74} A11 11 0 0 1 ${x + 2} ${67}`}
              stroke="#FFFFFF"
              strokeWidth={3.2}
              strokeLinecap="round"
              fill="none"
              opacity={0.85}
            />
            <circle cx={x + 7} cy={84} r={2.4} fill="#FFFFFF" opacity={0.6} />
          </g>
        ))}
        <g clipPath={url.lensClip}>
          <path
            className="la la-shine"
            style={lv({ d: '3.4s', amp: '96px' })}
            d="M6 100 L18 56 L26 56 L14 100Z"
            fill="#FFFFFF"
            opacity={0.75}
          />
        </g>
      </g>
    </>
  );
}

function Pin() {
  const { ids, url } = useGradientIds(['pin', 'flag'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.pin}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#B79CFF'],
            [0.55, '#8B6CF6'],
            [1, '#5B3FD0'],
          ]}
        />
        <Linear
          id={ids.flag}
          stops={[
            [0, '#FFB547'],
            [1, '#FF861C'],
          ]}
        />
      </defs>
      <ellipse
        className="la la-ripple"
        style={lv({ d: '2.2s', s: 1.7 })}
        cx={60}
        cy={100}
        rx={24}
        ry={6}
        fill="none"
        stroke="#5B3FD0"
        strokeWidth={2}
        opacity={0.35}
      />
      <ellipse cx={60} cy={100} rx={24} ry={6} fill="#5B3FD0" opacity={0.18} />
      <ellipse cx={60} cy={100} rx={12} ry={3} fill="#5B3FD0" opacity={0.3} />
      <g className="la la-hop" style={lv({ d: '2.2s', amp: '-7px' })}>
        <path
          d="M60 100 C60 100 28 68 28 46 A32 32 0 1 1 92 46 C92 68 60 100 60 100Z"
          fill={url.pin}
        />
        <circle cx={60} cy={46} r={17} fill="#FFFFFF" />
        <rect x={53} y={34} width={3} height={24} rx={1.5} fill="#1A2350" />
        <path
          className="la la-wave"
          style={lv({ d: '0.9s', amp: '-12deg', o: '0% 50%' })}
          d="M56 35 L72 40 L56 46Z"
          fill={url.flag}
        />
        <Gloss d="M38 30 Q46 18 58 16 Q46 24 42 40Z" opacity={0.45} />
      </g>
    </>
  );
}

function TicketArt() {
  const { ids, url } = useGradientIds(['ticket', 'star', 'notch', 'clip'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.ticket}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFA3BE'],
            [0.6, '#F7668F'],
            [1, '#E0436F'],
          ]}
        />
        <Linear
          id={ids.star}
          stops={[
            [0, '#FFEC8A'],
            [1, '#FFB020'],
          ]}
        />
        <mask id={ids.notch}>
          <rect width={120} height={120} fill="#FFFFFF" />
          <circle cx={16} cy={60} r={7} fill="#000000" />
          <circle cx={104} cy={60} r={7} fill="#000000" />
        </mask>
      </defs>
      <clipPath id={ids.clip}>
        <rect x={16} y={34} width={88} height={52} rx={9} />
      </clipPath>
      <GroundShadow cy={100} rx={40} ry={6} />
      <g className="la la-rock" style={lv({ d: '4s', amp: '3deg', o: '50% 60%' })}>
        <g transform="rotate(-12 60 60)">
          <rect
            x={16}
            y={34}
            width={88}
            height={52}
            rx={9}
            fill={url.ticket}
            mask={`url(#${ids.notch})`}
          />
          <path
            d="M78 38 V82"
            stroke="#FFFFFF"
            strokeWidth={2}
            strokeDasharray="3 4"
            opacity={0.75}
          />
          <path
            className="la la-pulse"
            style={lv({ d: '1.8s', s: 1.14 })}
            d="M48 44 L52.5 54 L63 55 L55 62 L57.5 72 L48 66.5 L38.5 72 L41 62 L33 55 L43.5 54Z"
            fill={url.star}
          />
          <rect x={84} y={46} width={12} height={4} rx={2} fill="#FFFFFF" opacity={0.7} />
          <rect x={84} y={56} width={9} height={4} rx={2} fill="#FFFFFF" opacity={0.55} />
          <rect x={84} y={66} width={12} height={4} rx={2} fill="#FFFFFF" opacity={0.7} />
          <Gloss d="M25 37 H96 Q101 37 101 41 H22 Q22 37 25 37Z" opacity={0.4} />
          <g clipPath={url.clip}>
            <path
              className="la la-shine"
              style={lv({ d: '3.2s', amp: '110px' })}
              d="M-4 90 L8 30 L18 30 L6 90Z"
              fill="#FFFFFF"
              opacity={0.55}
            />
          </g>
        </g>
      </g>
    </>
  );
}

function Shield() {
  const { ids, url } = useGradientIds(['shield', 'inner'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.shield}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#6EF0DA'],
            [0.55, '#22BFA6'],
            [1, '#0E8C7A'],
          ]}
        />
        <Linear
          id={ids.inner}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#A7F7E8'],
            [1, '#2DD4BF'],
          ]}
        />
      </defs>
      <GroundShadow cy={106} rx={30} ry={5} />
      <path
        className="la la-ripple"
        style={lv({ d: '2.8s', s: 1.35 })}
        d="M60 14 L96 28 V56 C96 80 80 94 60 104 C40 94 24 80 24 56 V28Z"
        fill="none"
        stroke="#22BFA6"
        strokeWidth={3}
        opacity={0.4}
      />
      <g className="la la-pulse" style={lv({ d: '2.8s', s: 1.04 })}>
        <path d="M60 14 L96 28 V56 C96 80 80 94 60 104 C40 94 24 80 24 56 V28Z" fill={url.shield} />
        <path
          d="M60 24 L86 34 V56 C86 74 75 85 60 93 C45 85 34 74 34 56 V34Z"
          fill={url.inner}
          opacity={0.45}
        />
        <path
          d="M44 58 L56 70 L78 46"
          stroke="#FFFFFF"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Gloss d="M30 32 L58 20 L58 26 L34 36 V56 Q34 66 38 74 Q30 66 30 56Z" opacity={0.4} />
      </g>
    </>
  );
}

function Sparkles() {
  const { ids, url } = useGradientIds(['big', 'small'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.big}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFF0A0'],
            [0.5, '#FFCB3D'],
            [1, '#FF9F1A'],
          ]}
        />
        <Linear
          id={ids.small}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFB3D1'],
            [1, '#B07CFF'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={28} ry={5} />
      <g className="la la-pulse" style={lv({ d: '2.6s', s: 1.08 })}>
        <path
          d="M58 16 C61 44 68 52 96 56 C68 60 61 68 58 98 C55 68 48 60 20 56 C48 52 55 44 58 16Z"
          fill={url.big}
        />
        <Gloss d="M58 24 C57 44 52 50 34 54 C50 50 55 44 58 24Z" opacity={0.6} />
      </g>
      <path
        className="la la-twinkle"
        style={lv({ d: '2s' })}
        d="M92 18 C93 28 96 31 104 32 C96 33 93 36 92 46 C91 36 88 33 80 32 C88 31 91 28 92 18Z"
        fill={url.small}
      />
      <path
        className="la la-twinkle"
        style={lv({ d: '2s', delay: '-1s' })}
        d="M30 76 C31 84 33 86 40 87 C33 88 31 90 30 98 C29 90 27 88 20 87 C27 86 29 84 30 76Z"
        fill={url.small}
      />
    </>
  );
}

function Camera() {
  const { ids, url } = useGradientIds(['body', 'lens', 'top'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.body}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FF9EC0'],
            [0.6, '#F06292'],
            [1, '#C2416E'],
          ]}
        />
        <Radial
          id={ids.lens}
          cx={0.4}
          cy={0.35}
          r={0.7}
          stops={[
            [0, '#D6FAFF'],
            [0.35, '#7FD8F7'],
            [0.75, '#2A8FD0'],
            [1, '#164F8F'],
          ]}
        />
        <Linear
          id={ids.top}
          stops={[
            [0, '#FFC1D6'],
            [1, '#F48FB1'],
          ]}
        />
      </defs>
      <GroundShadow cy={100} rx={42} ry={6} />
      <rect x={40} y={28} width={30} height={12} rx={5} fill={url.top} />
      <rect x={16} y={36} width={88} height={58} rx={16} fill={url.body} />
      <rect x={80} y={42} width={14} height={8} rx={3} fill="#FFF3B0" />
      <path
        className="la la-twinkle"
        style={lv({ d: '2.4s' })}
        d="M87 30 L89 40 L99 42 L89 44 L87 54 L85 44 L75 42 L85 40Z"
        fill="#FFF7C2"
        opacity={0.95}
      />
      <circle cx={58} cy={66} r={22} fill="#FFFFFF" />
      <circle
        className="la la-pulse"
        style={lv({ d: '2.4s', s: 0.9 })}
        cx={58}
        cy={66}
        r={17}
        fill={url.lens}
      />
      <path
        d="M48 60 A11 11 0 0 1 58 53"
        stroke="#FFFFFF"
        strokeWidth={3.2}
        strokeLinecap="round"
        fill="none"
        opacity={0.85}
      />
      <Gloss d="M22 42 Q22 38 28 38 H96 Q60 41 26 52Z" opacity={0.35} />
    </>
  );
}

function Folder() {
  const { ids, url } = useGradientIds(['back', 'front', 'paper'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.back}
          stops={[
            [0, '#5AA2FF'],
            [1, '#2F6FE8'],
          ]}
        />
        <Linear
          id={ids.front}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8CC4FF'],
            [0.6, '#4C8EF5'],
            [1, '#2F6FE8'],
          ]}
        />
        <Linear
          id={ids.paper}
          stops={[
            [0, '#FFFFFF'],
            [1, '#E3EAF4'],
          ]}
        />
      </defs>
      <GroundShadow cy={100} rx={42} ry={6} />
      <path d="M16 34 Q16 28 22 28 H46 L54 36 H98 Q104 36 104 42 V90 H16Z" fill={url.back} />
      <Live move="bob" d="3.6s" amp="-4px">
        <rect
          x={28}
          y={30}
          width={56}
          height={44}
          rx={5}
          fill={url.paper}
          transform="rotate(-6 56 52)"
        />
      </Live>
      <Live move="hop" d="3.6s" amp="-9px">
        <rect x={36} y={34} width={52} height={42} rx={5} fill={url.paper} />
        <path
          d="M44 46 H78 M44 54 H72 M44 62 H76"
          stroke="#B6C3D6"
          strokeWidth={3}
          strokeLinecap="round"
        />
      </Live>
      <path
        d="M12 52 Q12 46 18 46 H102 Q108 46 107 52 L102 88 Q101 94 95 94 H25 Q19 94 18 88Z"
        fill={url.front}
      />
      <Gloss d="M18 50 H100 Q60 54 20 64Z" opacity={0.35} />
      <rect x={52} y={60} width={16} height={6} rx={3} fill="#FFFFFF" opacity={0.7} />
      <Twinkle x={98} y={24} r={4.5} delay={-0.8} />
    </>
  );
}

function People() {
  const { ids, url } = useGradientIds(['a', 'b', 'skin'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.a}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#7FB2FF'],
            [1, '#2F6FE8'],
          ]}
        />
        <Linear
          id={ids.b}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFC36B'],
            [1, '#FF861C'],
          ]}
        />
        <Linear
          id={ids.skin}
          stops={[
            [0, '#FFE0C7'],
            [1, '#F5B98F'],
          ]}
        />
      </defs>
      <GroundShadow cy={102} rx={44} ry={6} />
      <path d="M58 98 Q58 66 80 66 Q102 66 102 98Z" fill={url.a} />
      <Live move="nod" d="4.4s" amp="5deg" o="50% 100%" delay="-2.2s">
        <circle cx={80} cy={48} r={15} fill={url.skin} />
        <path d="M65 44 Q66 30 80 30 Q95 30 95 44 Q88 37 80 38 Q71 38 65 44Z" fill="#5B3A2E" />
        <Eyes x={77} y={48} gap={10} r={1.9} />
        <path
          d="M73 54 q4 4 8 0"
          stroke="#A8553A"
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <path d="M18 98 Q18 62 44 62 Q70 62 70 98Z" fill={url.b} />
      <Live move="nod" d="4.4s" amp="-5deg" o="50% 100%">
        <circle cx={44} cy={42} r={17} fill={url.skin} />
        <path d="M27 40 Q28 22 44 22 Q61 22 61 40 Q50 30 38 34 Q31 36 27 40Z" fill="#2E2A4F" />
        <Eyes x={47} y={43} gap={12} r={2.1} />
        <path
          d="M42 50 q5 5 10 0"
          stroke="#A8553A"
          strokeWidth={2.2}
          strokeLinecap="round"
          fill="none"
        />
      </Live>
      <Live move="rise" d="3.2s" amp="-12px">
        <path
          d="M63 24 C60 20 54 22 55.5 26.5 C56.5 29.5 63 33 63 33 C63 33 69.5 29.5 70.5 26.5 C72 22 66 20 63 24Z"
          fill="#F0507F"
        />
      </Live>
      <Gloss d="M24 70 Q30 64 40 64 Q30 70 26 84Z" opacity={0.4} />
    </>
  );
}

/* Organizer tools and moments: planning, answers, partners, settings, the menu, done. */

function Calendar() {
  const { ids, url } = useGradientIds(['page', 'band', 'ring', 'day'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.page}
          stops={[
            [0, '#FFFFFF'],
            [1, '#E3E9F6'],
          ]}
        />
        <Linear
          id={ids.band}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#7FB2FF'],
            [1, '#2F5FE0'],
          ]}
        />
        <Linear
          id={ids.ring}
          stops={[
            [0, '#9AA6C8'],
            [1, '#5E6A91'],
          ]}
        />
        <Linear
          id={ids.day}
          stops={[
            [0, '#FFC36B'],
            [1, '#FF861C'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={40} />
      <rect x={20} y={24} width={80} height={76} rx={14} fill={url.page} />
      <path d="M20 38 Q20 24 34 24 H86 Q100 24 100 38 V46 H20Z" fill={url.band} />
      <Live move="hop" d="4.2s" amp="-3px">
        <rect x={38} y={16} width={7} height={18} rx={3.5} fill={url.ring} />
        <rect x={75} y={16} width={7} height={18} rx={3.5} fill={url.ring} />
      </Live>
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) =>
          row === 1 && col === 2 ? null : (
            <rect
              key={`${row}-${col}`}
              x={30 + col * 16}
              y={54 + row * 14}
              width={10}
              height={8}
              rx={3}
              fill="#C9D3EA"
            />
          ),
        ),
      )}
      <Live move="ripple" d="2.8s" s={1.7}>
        <circle cx={67} cy={72} r={11} fill="#FF9A30" opacity={0.3} />
      </Live>
      <Live move="pulse" d="2.8s" s={1.12}>
        <circle cx={67} cy={72} r={11} fill={url.day} />
        <path
          d="M61.5 72 L65.5 76 L73 68.5"
          stroke="#FFFFFF"
          strokeWidth={3.2}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Live>
      <Gloss d="M24 40 Q24 28 36 28 H70 Q40 30 28 44Z" opacity={0.4} />
    </>
  );
}

function Chart() {
  const { ids, url } = useGradientIds(['board', 'a', 'b', 'c'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.board}
          stops={[
            [0, '#FFFFFF'],
            [1, '#E1E7F5'],
          ]}
        />
        <Linear
          id={ids.a}
          stops={[
            [0, '#8FC0FF'],
            [1, '#3A6FE6'],
          ]}
        />
        <Linear
          id={ids.b}
          stops={[
            [0, '#8BE6C2'],
            [1, '#1FAF8A'],
          ]}
        />
        <Linear
          id={ids.c}
          stops={[
            [0, '#FFC36B'],
            [1, '#FF861C'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={42} />
      <rect x={16} y={22} width={88} height={78} rx={16} fill={url.board} />
      <path d="M28 88 H92" stroke="#C9D3EA" strokeWidth={3} strokeLinecap="round" />
      <Live move="flap" d="2.7s" s={0.8} o="50% 100%" delay="0s">
        <rect x={32} y={60} width={14} height={26} rx={5} fill={url.a} />
        <Gloss d="M34 62 Q34 60 38 60 H40 Q36 66 35 80Z" opacity={0.5} />
      </Live>
      <Live move="flap" d="2.7s" s={0.8} o="50% 100%" delay="-0.9s">
        <rect x={53} y={46} width={14} height={40} rx={5} fill={url.b} />
        <Gloss d="M55 48 Q55 46 59 46 H61 Q57 54 56 72Z" opacity={0.5} />
      </Live>
      <Live move="flap" d="2.7s" s={0.8} o="50% 100%" delay="-1.8s">
        <rect x={74} y={34} width={14} height={52} rx={5} fill={url.c} />
        <Gloss d="M76 36 Q76 34 80 34 H82 Q78 44 77 66Z" opacity={0.5} />
      </Live>
      <Gloss d="M20 36 Q20 26 30 26 H64 Q36 28 24 42Z" opacity={0.45} />
    </>
  );
}

function Store() {
  const { ids, url } = useGradientIds(['wall', 'awning', 'door', 'glass'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.wall}
          stops={[
            [0, '#FFF4E4'],
            [1, '#F3D9B8'],
          ]}
        />
        <Linear
          id={ids.awning}
          stops={[
            [0, '#FFB06A'],
            [1, '#F2742B'],
          ]}
        />
        <Linear
          id={ids.door}
          stops={[
            [0, '#7FA6F5'],
            [1, '#3A62C9'],
          ]}
        />
        <Linear
          id={ids.glass}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#E6F3FF'],
            [1, '#A9CBF2'],
          ]}
        />
      </defs>
      <GroundShadow cy={104} rx={44} />
      <rect x={22} y={44} width={76} height={58} rx={6} fill={url.wall} />
      <path d="M16 30 Q16 24 22 24 H98 Q104 24 104 30 V46 H16Z" fill={url.awning} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${24 + i * 16} 24 h8 v22 h-8z`} fill="#FFFFFF" opacity={0.85} />
      ))}
      <path
        className="la la-flap"
        style={lv({ d: '2.6s', s: 0.6, o: '50% 0%' })}
        d="M16 46 Q24 54 32 46 Q40 54 48 46 Q56 54 64 46 Q72 54 80 46 Q88 54 96 46 Q100 50 104 46"
        fill={url.awning}
      />
      <rect x={30} y={60} width={28} height={22} rx={5} fill={url.glass} />
      <rect x={66} y={60} width={22} height={42} rx={5} fill={url.door} />
      <circle cx={82} cy={82} r={2} fill="#FFFFFF" />
      <Live move="rock" d="3s" amp="8deg" o="50% 0%">
        <path d="M77 62 L71 70 M77 62 L83 70" stroke="#FFFFFF" strokeWidth={1.4} />
        <rect x={69} y={69} width={16} height={8} rx={2.5} fill="#FFF6E0" />
        <path d="M72 73 H82" stroke="#F2742B" strokeWidth={2} strokeLinecap="round" />
      </Live>
      <Twinkle x={52} y={68} r={3.6} delay={-1} />
      <path d="M36 66 L44 66" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" />
      <Gloss d="M20 30 Q20 27 24 27 H60 Q36 30 22 40Z" opacity={0.35} />
    </>
  );
}

function Gear() {
  const { ids, url } = useGradientIds(['cog', 'hub'] as const);
  const teeth = Array.from({ length: 8 }, (_, i) => (i * 360) / 8);
  return (
    <>
      <defs>
        <Linear
          id={ids.cog}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#B9B4FF'],
            [0.55, '#7C74F0'],
            [1, '#5A4FD6'],
          ]}
        />
        <Radial
          id={ids.hub}
          cx={0.4}
          cy={0.35}
          stops={[
            [0, '#FFFFFF'],
            [1, '#DCE2F5'],
          ]}
        />
      </defs>
      <GroundShadow cy={106} rx={34} />
      <g transform="translate(60 58)">
        <Live move="spin" d="14s">
          {teeth.map((deg) => (
            <rect
              key={deg}
              x={-9}
              y={-44}
              width={18}
              height={20}
              rx={5}
              fill={url.cog}
              transform={`rotate(${deg})`}
            />
          ))}
        </Live>
        <circle r={32} fill={url.cog} />
        <circle r={13} fill={url.hub} />
      </g>
      <Gloss d="M36 46 Q42 30 60 28 Q46 36 40 54Z" opacity={0.45} />
    </>
  );
}

function Cloche() {
  const { ids, url } = useGradientIds(['dome', 'plate'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.dome}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#8CC2FF'],
            [0.6, '#3B7BEA'],
            [1, '#2852C2'],
          ]}
        />
        <Linear
          id={ids.plate}
          stops={[
            [0, '#6FA4F8'],
            [1, '#2A55C4'],
          ]}
        />
      </defs>
      <GroundShadow cy={100} rx={44} />
      <Steam xs={[34, 60, 86]} y={88} height={16} />
      <Live move="hop" d="3.4s" amp="-12px">
        <circle cx={60} cy={30} r={6} fill={url.dome} />
        <path d="M20 84 Q20 38 60 36 Q100 38 100 84Z" fill={url.dome} />
        <Gloss d="M30 76 Q30 50 54 44 Q38 54 36 78Z" opacity={0.45} />
      </Live>
      <rect x={12} y={84} width={96} height={9} rx={4.5} fill={url.plate} />
    </>
  );
}

function Check() {
  const { ids, url } = useGradientIds(['disc'] as const);
  return (
    <>
      <defs>
        <Radial
          id={ids.disc}
          cx={0.42}
          cy={0.34}
          r={0.62}
          stops={[
            [0, '#8BEBC4'],
            [0.6, '#34C48E'],
            [1, '#16996C'],
          ]}
        />
      </defs>
      <Live move="ripple" d="3s" s={1.35}>
        <circle cx={60} cy={60} r={42} fill="#34C48E" opacity={0.22} />
      </Live>
      <circle cx={60} cy={60} r={42} fill={url.disc} />
      <Live move="pulse" d="3s" s={1.12}>
        <path
          d="M41 61 L54 74 L80 47"
          stroke="#FFFFFF"
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Live>
      <Gloss d="M30 48 Q36 26 60 22 Q40 32 34 56Z" opacity={0.4} />
    </>
  );
}

function Salad() {
  const { ids, url } = useGradientIds(['bowl', 'rim', 'leaf', 'leafDark'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.bowl}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D6DEEA'],
          ]}
        />
        <Linear
          id={ids.rim}
          stops={[
            [0, '#F2F5FA'],
            [1, '#C9D3E2'],
          ]}
        />
        <Linear
          id={ids.leaf}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#A6E36E'],
            [1, '#4DAE3C'],
          ]}
        />
        <Linear
          id={ids.leafDark}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#6CC75A'],
            [1, '#2E8A3A'],
          ]}
        />
      </defs>
      <GroundShadow cy={102} rx={42} />
      <Live move="rock" d="3.6s" amp="3deg" o="50% 100%">
        <path d="M26 56 Q34 30 50 40 Q56 26 70 34 Q86 28 92 52Z" fill={url.leafDark} />
      </Live>
      <Live move="rock" d="3s" amp="-3deg" o="50% 100%">
        <path d="M30 58 Q36 40 52 46 Q60 34 74 42 Q88 40 90 58Z" fill={url.leaf} />
      </Live>
      <Live move="flip" d="4.4s" amp="-26px">
        <circle cx={46} cy={50} r={7} fill="#FF5A4E" />
        <circle cx={44} cy={48} r={2} fill="#FFFFFF" opacity={0.6} />
      </Live>
      <Live move="flip" d="4.4s" amp="-18px" delay="-1.1s">
        <circle cx={74} cy={48} r={6} fill="#FF7A45" />
      </Live>
      <ellipse cx={61} cy={50} rx={7} ry={5} fill="#FFFFFF" />
      <ellipse cx={61} cy={50} rx={3.4} ry={2.6} fill="#FFC93C" />
      <path d="M18 56 H102 Q100 86 72 94 H48 Q20 86 18 56Z" fill={url.bowl} />
      <rect x={16} y={52} width={88} height={8} rx={4} fill={url.rim} />
      <Gloss d="M26 64 Q30 80 46 88 Q30 84 24 66Z" opacity={0.6} />
    </>
  );
}

function Plate() {
  const { ids, url } = useGradientIds(['plate', 'well', 'food', 'herb'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.plate}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D9E0EA'],
          ]}
        />
        <Linear
          id={ids.well}
          stops={[
            [0, '#E9EDF3'],
            [1, '#FAFBFD'],
          ]}
        />
        <Linear
          id={ids.food}
          x1={0.2}
          y1={0}
          x2={0.8}
          y2={1}
          stops={[
            [0, '#FFD27A'],
            [0.6, '#F0A23B'],
            [1, '#D9822B'],
          ]}
        />
        <Linear
          id={ids.herb}
          stops={[
            [0, '#8BD86A'],
            [1, '#3E9E46'],
          ]}
        />
      </defs>
      <GroundShadow cy={96} rx={46} ry={7} />
      <ellipse cx={60} cy={72} rx={48} ry={20} fill={url.plate} />
      <ellipse cx={60} cy={70} rx={36} ry={13} fill={url.well} />
      <path d="M36 70 Q38 46 60 44 Q82 46 84 70 Q60 78 36 70Z" fill={url.food} />
      <path
        d="M44 60 Q52 54 60 58 Q68 54 76 60"
        stroke="#FFFFFF"
        strokeOpacity={0.55}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
      />
      <Steam xs={[42, 78]} y={44} />
      <Live move="rock" d="2.8s" amp="7deg" o="30% 100%">
        <path d="M56 46 Q54 36 62 34 Q62 42 58 46Z" fill={url.herb} />
        <path d="M60 45 Q66 36 72 40 Q66 44 61 46Z" fill={url.herb} />
      </Live>
      <circle cx={42} cy={74} r={4} fill="#FF6B5A" />
      <circle cx={80} cy={73} r={3.4} fill="#7CC768" />
      <Gloss d="M18 70 Q22 60 40 56 Q26 64 24 74Z" opacity={0.6} />
    </>
  );
}

function Dessert() {
  const { ids, url } = useGradientIds(['plate', 'sponge', 'cream', 'berry'] as const);
  return (
    <>
      <defs>
        <Linear
          id={ids.plate}
          stops={[
            [0, '#FFFFFF'],
            [1, '#D9E0EA'],
          ]}
        />
        <Linear
          id={ids.sponge}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#FFE2A8'],
            [1, '#E9B566'],
          ]}
        />
        <Linear
          id={ids.cream}
          stops={[
            [0, '#FFFFFF'],
            [1, '#FBE6EE'],
          ]}
        />
        <Radial
          id={ids.berry}
          cx={0.35}
          cy={0.3}
          stops={[
            [0, '#FF8FA3'],
            [1, '#D6264A'],
          ]}
        />
      </defs>
      <GroundShadow cy={98} rx={44} ry={6} />
      <ellipse cx={60} cy={84} rx={46} ry={13} fill={url.plate} />
      <path d="M30 80 L34 50 L88 40 L90 74Z" fill={url.sponge} />
      <path d="M31 68 L89 58 L89.6 64 L30.4 74Z" fill="#E5507A" opacity={0.75} />
      <path d="M33 52 Q36 42 50 42 L86 36 Q92 36 89 42 L88 42 L34 52Z" fill={url.cream} />
      <path
        d="M36 50 Q40 44 46 48 Q52 42 58 46 Q64 40 70 44 Q76 38 82 42 Q86 38 88 41"
        stroke={url.cream}
        strokeWidth={5}
        fill="none"
        strokeLinecap="round"
      />
      <Live move="hop" d="2.8s" amp="-9px">
        <circle cx={70} cy={34} r={7} fill={url.berry} />
        <circle cx={67.6} cy={31.6} r={1.8} fill="#FFFFFF" opacity={0.75} />
        <path
          d="M70 27 Q72 21 77 21"
          stroke="#3E9E46"
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
        />
      </Live>
      <Twinkle x={30} y={36} r={4.5} delay={-0.6} />
      <Twinkle x={98} y={56} r={3.4} delay={-1.5} />
      <Gloss d="M36 56 Q36 52 40 52 L44 52 Q38 60 38 72Z" opacity={0.45} />
    </>
  );
}

const artComponents: Record<ArtKind, ComponentType> = {
  ...packedArt,
  meal: Meal,
  bus: Bus,
  train: Train,
  ferry: Ferry,
  sailboat: Sailboat,
  plane: Plane,
  car: Car,
  binoculars: Binoculars,
  pin: Pin,
  ticket: TicketArt,
  shield: Shield,
  sparkles: Sparkles,
  camera: Camera,
  folder: Folder,
  people: People,
  calendar: Calendar,
  chart: Chart,
  store: Store,
  gear: Gear,
  cloche: Cloche,
  check: Check,
  salad: Salad,
  plate: Plate,
  dessert: Dessert,
  coffee: Coffee,
  dinner: Dinner,
  grill: Grill,
  zoo: Zoo,
  aquarium: Aquarium,
  ferris: Ferris,
  museum: Museum,
  concert: Concert,
  spa: Spa,
  sauna: Sauna,
  birdwatching: Birdwatching,
  hiking: Hiking,
  beach: Beach,
  kayak: Kayak,
  campfire: Campfire,
  aurora: Aurora,
  walk: Walk,
  megaphone: Megaphone,
  workshop: Workshop,
  party: Party,
  hotel: Hotel,
  shopping: Shopping,
  care: Care,
  tram: Tram,
  taxi: Taxi,
  bike: Bike,
  cableCar: CableCar,
  picnic: Picnic,
  wine: Wine,
  drinks: Drinks,
  theatre: Theatre,
  cinema: Cinema,
  castle: Castle,
  bowling: Bowling,
  ski: Ski,
  golf: Golf,
  fishing: Fishing,
  sports: Sports,
  plus: PlusArt,
  chat: Chat,
};
