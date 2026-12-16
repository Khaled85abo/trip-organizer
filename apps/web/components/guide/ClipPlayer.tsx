'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useReducedMotionPreference } from '@/lib/motion/useReducedMotionPreference';

/**
 * A clip in a drawn phone (docs/plans/guide.md, 5): muted and looping, playing
 * only while it is on screen, with a pause button (WCAG 2.2.2: anything that
 * moves for more than five seconds can be stopped). Under reduced motion it
 * shows its first frame and waits for a tap.
 */
export function ClipPlayer({
  mp4,
  webm,
  poster,
  width,
  height,
  label,
  caption,
  playLabel,
  pauseLabel,
}: {
  mp4: string;
  webm: string;
  poster: string;
  width: number;
  height: number;
  /** What happens in the clip, for screen readers. */
  label: string;
  caption?: ReactNode;
  playLabel: string;
  pauseLabel: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotionPreference();
  const [paused, setPaused] = useState(true);
  // The reader's own choice wins over playing on sight.
  const [stopped, setStopped] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = video.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(Boolean(entry?.isIntersecting)),
      {
        threshold: 0.5,
      },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (visible && !reduced && !stopped) void el.play().catch(() => {});
    else el.pause();
  }, [visible, reduced, stopped]);

  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) {
      setStopped(false);
      void el.play().catch(() => {});
    } else {
      setStopped(true);
      el.pause();
    }
  };

  return (
    <figure className="guide-figure my-8 flex flex-col items-center gap-3">
      <div className="guide-frame guide-frame-phone relative w-[min(78vw,18.5rem)] shrink-0">
        <div className="guide-frame-screen">
          <video
            ref={video}
            width={width}
            height={height}
            poster={poster}
            muted
            loop
            playsInline
            preload="none"
            aria-label={label}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            className="block h-auto w-full"
          >
            <source src={webm} type="video/webm" />
            <source src={mp4} type="video/mp4" />
          </video>
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? playLabel : pauseLabel}
          className="glass absolute bottom-4 end-4 grid size-11 place-items-center rounded-full text-text"
        >
          {paused ? (
            <Play aria-hidden className="size-5 translate-x-px rtl:-scale-x-100" />
          ) : (
            <Pause aria-hidden className="size-5" />
          )}
        </button>
      </div>
      {caption ? (
        <figcaption className="max-w-md text-center text-sm text-text-muted">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
