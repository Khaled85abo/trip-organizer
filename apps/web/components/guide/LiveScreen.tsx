'use client';

import { useEffect, useRef, useState } from 'react';
import { cx } from '@/lib/cx';
import type { PartBox } from '@/lib/guide/scene';
import { takeTurn } from '@/lib/guide/turns';

/** What the page in the frame tells when it shows what it should (live/ReplayProvider.tsx). */
interface ReadyMessage {
  guideScreen?: string;
  parts?: Record<string, PartBox>;
}

/** After this long without its screen, the frame shows what it would have shown, in words. */
const GIVE_UP_MS = 20_000;

/**
 * One of the app's own screens inside the guide's drawn frame
 * (docs/plans/guide-live-screens.md, 2.3): its page at its real size, scaled
 * to the frame, loaded when the reader comes near and the ones before it are
 * done. For a screen reader it is one image with the alt text; nothing in it
 * can be tapped or focused.
 */
export function LiveScreen({
  src,
  width,
  height,
  alt,
  first = false,
  onParts,
}: {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** The page's first: it is in the page's HTML, so it starts before the guide's own code. */
  first?: boolean;
  /** Where its numbered parts are, once it shows them. */
  onParts?: (parts: Record<string, PartBox>) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [turn, setTurn] = useState(false);
  const passTurn = useRef<(() => void) | null>(null);
  const [scale, setScale] = useState<number | null>(null);
  const tellParts = useRef(onParts);
  useEffect(() => {
    tellParts.current = onParts;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  useEffect(() => {
    if (!box.current) return;
    const pass = takeTurn(box.current, () => setTurn(true));
    passTurn.current = pass;
    return pass;
  }, []);
  useEffect(() => {
    if (state !== 'loading') passTurn.current?.();
  }, [state]);

  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    let timer: number | undefined;
    const ready = (parts: Record<string, PartBox> | undefined) => {
      window.clearTimeout(timer);
      setState('ready');
      if (parts) tellParts.current?.(parts);
    };
    /** The page in the frame; null when the browser could not load it (its own error page). */
    const page = () => {
      try {
        return el.contentDocument;
      } catch {
        return null;
      }
    };
    const says = () => page()?.documentElement?.dataset;
    const isReady = () => says()?.guideScreen === 'ready';
    const onMessage = (event: MessageEvent<ReadyMessage | null>) => {
      if (event.source !== el.contentWindow || event.origin !== window.location.origin) return;
      if (event.data?.guideScreen === 'ready') ready(event.data.parts);
    };
    const look = () => {
      if (isReady())
        return ready(JSON.parse(says()?.guideParts ?? '{}') as Record<string, PartBox>);
      window.clearTimeout(timer);
      const loaded = page();
      if (!loaded) setState('failed');
      // Still blank: the reader is not near it yet, or it is not its turn.
      else if (loaded.URL !== 'about:blank')
        timer = window.setTimeout(() => setState('failed'), GIVE_UP_MS);
    };
    // With the connection back, a screen that could not load tries again.
    const onOnline = () => {
      setState((now) => (now === 'failed' ? 'loading' : now));
      setAttempt((n) => (isReady() ? n : n + 1));
    };
    // It may have finished, or failed, before this page's code started.
    look();
    window.addEventListener('message', onMessage);
    window.addEventListener('online', onOnline);
    el.addEventListener('load', look);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('online', onOnline);
      el.removeEventListener('load', look);
    };
  }, [attempt]);

  return (
    <div
      ref={box}
      role="img"
      aria-label={alt}
      data-state={state}
      className="guide-live"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* Its corner is the same in both writing directions: the page in it turns itself. */}
      <div dir="ltr" className="guide-live-scale" aria-hidden inert>
        <iframe
          key={attempt}
          ref={frame}
          src={first || turn ? src : undefined}
          title={alt}
          loading={turn ? 'eager' : 'lazy'}
          tabIndex={-1}
          width={width}
          height={height}
          style={scale === null ? undefined : { transform: `scale(${scale})` }}
        />
      </div>
      <p aria-hidden className={cx('guide-live-words', state !== 'failed' && 'invisible')}>
        {alt}
      </p>
    </div>
  );
}
