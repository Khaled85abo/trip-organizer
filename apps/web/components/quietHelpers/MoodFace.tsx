import { useId } from 'react';
import type { Mood } from '@trip-organizer/shared';

/** Soft, never alarming: warm yellow, calm blue, quiet violet. */
const looks: Record<Mood, { light: string; deep: string; mouth: string; eyes: 'open' | 'low' }> = {
  good: { light: '#ffe9a8', deep: '#ffc24d', mouth: 'M17 28.5c3.8 5 10.2 5 14 0', eyes: 'open' },
  tired: { light: '#d5e6ff', deep: '#8fb8f2', mouth: 'M18 31h12', eyes: 'low' },
  rough: { light: '#e6dbff', deep: '#ae95e6', mouth: 'M18 33c3-3.6 9-3.6 12 0', eyes: 'low' },
};

/** One of the three faces of *How are you holding up?*, glossy like the app's other art. */
export function MoodFace({ mood, className }: { mood: Mood; className?: string }) {
  const id = useId();
  const { light, deep, mouth, eyes } = looks[mood];
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className}>
      <defs>
        <radialGradient id={id} cx="35%" cy="28%" r="80%">
          <stop offset="0" stopColor={light} />
          <stop offset="1" stopColor={deep} />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="21" fill={`url(#${id})`} />
      <ellipse cx="18" cy="12" rx="9" ry="4.5" fill="#fff" opacity="0.45" />
      <g stroke="#3b3350" strokeWidth="2.6" strokeLinecap="round" fill="none">
        {eyes === 'open' ? (
          <path d="M17 19.5v2.5M31 19.5v2.5" />
        ) : (
          <path d="M14.5 21.5c1.6 1.4 3.6 1.4 5 0M28.5 21.5c1.6 1.4 3.6 1.4 5 0" />
        )}
        <path d={mouth} />
      </g>
    </svg>
  );
}
