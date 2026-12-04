'use client';

import { Gloss, Linear, useGradientIds } from './paint';

/** The app's mark: a travel case with a landscape on it (design/). Decorative. */
export function AppMark({ className }: { className?: string }) {
  const { ids, url } = useGradientIds(['case', 'land', 'handle'] as const);
  return (
    <svg viewBox="0 0 64 64" aria-hidden focusable="false" className={className}>
      <defs>
        <Linear
          id={ids.case}
          x1={0}
          y1={0}
          x2={1}
          y2={1}
          stops={[
            [0, '#5AA2FF'],
            [0.6, '#2F6FE8'],
            [1, '#2152C4'],
          ]}
        />
        <Linear
          id={ids.land}
          stops={[
            [0, '#5ED69A'],
            [1, '#1F9E6A'],
          ]}
        />
        <Linear
          id={ids.handle}
          stops={[
            [0, '#3B7BF0'],
            [1, '#1E4FB8'],
          ]}
        />
      </defs>
      <path
        d="M23 15 V11 Q23 7 27 7 H37 Q41 7 41 11 V15"
        stroke={url.handle}
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <rect x={6} y={14} width={52} height={42} rx={11} fill={url.case} />
      <path d="M6 44 Q16 36 26 42 T46 40 T58 42 V45 Q58 56 47 56 H17 Q6 56 6 45Z" fill={url.land} />
      <rect x={15} y={14} width={4} height={42} fill="#FFFFFF" opacity={0.18} />
      <rect x={45} y={14} width={4} height={42} fill="#FFFFFF" opacity={0.18} />
      <circle cx={32} cy={32} r={9.5} fill="#FFFFFF" />
      <path d="M32 26 V38 M26 32 H38" stroke="#2F6FE8" strokeWidth={3.2} strokeLinecap="round" />
      <Gloss d="M10 20 Q10 16 15 16 H40 Q20 18 12 28Z" opacity={0.35} />
    </svg>
  );
}
