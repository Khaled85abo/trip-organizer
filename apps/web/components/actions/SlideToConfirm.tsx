'use client';

import { Check, ChevronsRight } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { cx } from '@/lib/cx';
import { useDirection } from '@/lib/motion/direction';

const THUMB = 56;

/**
 * Slide-to-confirm (docs/05-design-system.md#signature-moments): drag the
 * thumb across to confirm. The thumb is also a button, so a tap, Enter or
 * Space confirms too: nothing depends on the gesture. Mirrored in RTL.
 */
export function SlideToConfirm({
  label,
  hint,
  onConfirm,
  disabled,
  done,
  doneLabel,
}: {
  label: string;
  hint: string;
  onConfirm: () => void;
  disabled?: boolean;
  done?: boolean;
  doneLabel: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const dir = useDirection();
  const [width, setWidth] = useState(0);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  /** A drag ends with a click event too; only a tap without movement confirms by click. */
  const dragged = useRef(false);
  const max = Math.max(0, width - THUMB);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, [done]);

  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || done) return;
    start.current = e.clientX;
    dragged.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (start.current === null) return;
    const delta = (e.clientX - start.current) * dir;
    if (Math.abs(delta) > 4) dragged.current = true;
    setOffset(Math.max(0, Math.min(max, delta)));
  };
  const onUp = () => {
    if (start.current === null) return;
    start.current = null;
    setDragging(false);
    if (max && offset >= max * 0.85) {
      setOffset(max);
      onConfirm();
    } else {
      setOffset(0);
    }
  };

  if (done) {
    return (
      <div className="flex min-h-14 items-center justify-center gap-2 rounded-pill bg-success px-4 font-semibold text-on-success">
        <Check aria-hidden className="size-5" strokeWidth={3} />
        {doneLabel}
      </div>
    );
  }

  const fill = max ? offset / max : 0;
  return (
    <div
      ref={track}
      className="relative flex min-h-14 select-none items-center overflow-hidden rounded-pill bg-surface-sunken"
    >
      <div
        aria-hidden
        className="absolute inset-y-0 start-0 rounded-pill bg-accent/80"
        style={{ width: `${THUMB + offset}px`, opacity: 0.35 + fill * 0.65 }}
      />
      <span
        aria-hidden
        className="pointer-events-none relative w-full px-16 text-center text-sm font-medium text-text-muted"
      >
        {hint}
      </span>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (dragged.current) {
            dragged.current = false;
            return;
          }
          onConfirm();
        }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-label={label}
        className={cx(
          'absolute start-1 top-1 grid size-12 touch-none place-items-center rounded-pill bg-accent text-on-accent shadow-card',
          'disabled:opacity-50',
          !dragging && 'transition-transform duration-200',
        )}
        style={{ transform: `translateX(${offset * dir}px)` }}
      >
        <ChevronsRight aria-hidden className="size-6 rtl:-scale-x-100" />
      </button>
    </div>
  );
}
