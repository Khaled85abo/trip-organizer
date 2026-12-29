import { useId } from 'react';
import { cx } from '@/lib/cx';

/** A small night sky with northern lights, glossy like the weather's icons. Decorative. */
export function AuroraIcon({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cx('shrink-0', className)}>
      <defs>
        <radialGradient id={`${id}s`} cx="0.35" cy="0.2" r="1">
          <stop offset="0" stopColor="#3B5BB5" />
          <stop offset="1" stopColor="#141C4A" />
        </radialGradient>
        <linearGradient id={`${id}g`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#7CF5C4" />
          <stop offset="0.45" stopColor="#34D3A6" stopOpacity="0.75" />
          <stop offset="1" stopColor="#8B7BFF" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <circle cx="32" cy="32" r="28" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="28" fill={`url(#${id}s)`} />
      <g clipPath={`url(#${id}c)`}>
        <path
          d="M0 44c8-9 14-3 21-8s9-12 18-10 13 9 25 3V4H0Z"
          fill={`url(#${id}g)`}
          opacity="0.95"
        />
        <path
          d="M0 50c10-6 17 1 25-5s11-9 19-6 12 4 20 0V20H0Z"
          fill={`url(#${id}g)`}
          opacity="0.6"
        />
        <path d="M2 60 18 46l8 6 12-10 24 18Z" fill="#0D1335" />
        <g fill="#FFFFFF">
          <circle cx="17" cy="17" r="1.3" />
          <circle cx="45" cy="14" r="1.6" />
          <circle cx="33" cy="9" r="1" />
          <circle cx="52" cy="24" r="1" />
        </g>
      </g>
      <ellipse cx="25" cy="14" rx="13" ry="6" fill="#FFFFFF" opacity="0.18" />
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.35"
        strokeWidth="2"
      />
    </svg>
  );
}
