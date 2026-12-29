'use client';

import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { headingFrom, relativeAngle, smoothHeading } from '@/lib/find/bearing';

/**
 * The phone's compass and the arrow that follows it, for *Find the group*
 * (docs/plans/day-companions.md, section 4) and the direction of the Qibla.
 */

/** iPhones ask before an app may read the compass; elsewhere there is nothing to ask. */
export async function askForCompass(): Promise<boolean> {
  const ask = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
    .requestPermission;
  return !ask || (await ask().catch(() => 'denied')) === 'granted';
}

/** Which way the phone faces, from its compass; smoothed. Null without a compass. */
export function useHeading(on: boolean) {
  const [heading, setHeading] = useState<number | null>(null);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const onEvent = (e: DeviceOrientationEvent) => {
      const next = headingFrom(
        e as DeviceOrientationEvent & { webkitCompassHeading?: number },
        screen.orientation?.angle ?? 0,
      );
      if (next === null) return;
      last.current = smoothHeading(last.current, next);
      setHeading(last.current);
    };
    const name =
      'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(name, onEvent as EventListener);
    return () => window.removeEventListener(name, onEvent as EventListener);
  }, [on]);
  return heading;
}

/** The big arrow. It turns the short way: 179° to −179° is two degrees, not a whole spin. */
export function CompassArrow({ angle, reduced }: { angle: number; reduced: boolean }) {
  const [turned, setTurned] = useState(angle);
  const step = relativeAngle(angle, turned);
  if (Math.abs(step) > 0.5) setTurned(turned + step);
  return (
    <motion.svg
      viewBox="0 0 100 100"
      aria-hidden
      className="size-44 drop-shadow-lg"
      animate={{ rotate: turned }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 120, damping: 20 }}
    >
      <defs>
        <linearGradient id="arrow-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-primary)" />
          <stop offset="1" stopColor="color-mix(in srgb, var(--color-primary) 70%, black)" />
        </linearGradient>
      </defs>
      <path
        d="M50 6 L80 78 L50 62 L20 78 Z"
        fill="url(#arrow-fill)"
        stroke="white"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M50 10 L50 62 L22 76 Z" fill="white" opacity="0.25" />
    </motion.svg>
  );
}
