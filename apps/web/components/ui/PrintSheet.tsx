'use client';

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/lib/cx';

/** Pictures that never come must not keep a print waiting for longer than this. */
const PATIENCE_MS = 30_000;

/**
 * What the browser prints instead of the page (styles/print.css): laid out in
 * millimetres, always light, in the trip's theme. *Save as PDF* is the
 * phone's or the computer's own, in the same dialog.
 *
 * With `onPrinted` it opens that dialog itself, once every picture on it is
 * in, and says when the dialog has closed. A picture whose address is still
 * asked for is a `data-waiting` element.
 */
export function PrintSheet({
  themeId,
  paper = 'sheet',
  className,
  onPrinted,
  children,
}: {
  themeId: string;
  /** The page it is laid out for: `sheet` keeps a margin, the others fill the paper. */
  paper?: 'sheet' | 'book' | 'poster-a4' | 'poster-a3';
  className?: string;
  onPrinted?: () => void;
  children: ReactNode;
}) {
  // <body> exists only in the browser.
  const [ready, setReady] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const printed = useEffectEvent(() => onPrinted?.());
  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const prints = Boolean(onPrinted);
  useEffect(() => {
    if (!ready || !prints) return;
    let done = false;
    const start = Date.now();
    const finish = () => {
      if (!done) printed();
      done = true;
    };
    const timer = setInterval(() => {
      const root = sheet.current;
      if (!root) return;
      const waiting =
        root.querySelector('[data-waiting]') !== null ||
        [...root.querySelectorAll('img')].some((img) => !img.complete);
      if (waiting && Date.now() - start < PATIENCE_MS) return;
      clearInterval(timer);
      window.addEventListener('afterprint', finish, { once: true });
      window.print();
    }, 200);
    return () => {
      done = true;
      clearInterval(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [ready, prints]);

  if (!ready) return null;
  return createPortal(
    <div
      ref={sheet}
      data-theme={themeId}
      data-mode="light"
      data-paper={paper}
      className={cx('print-sheet', className)}
    >
      {children}
    </div>,
    document.body,
  );
}
