'use client';

import { useEffect, useState, type RefObject } from 'react';

/**
 * Whether an element is on screen (or nearly), for live art: a gallery of
 * thirty moving illustrations only animates the ones the organizer can see.
 * One shared IntersectionObserver serves every caller.
 */
type Listener = (visible: boolean) => void;

let observer: IntersectionObserver | null = null;
const listeners = new WeakMap<Element, Listener>();

function sharedObserver() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) listeners.get(entry.target)?.(entry.isIntersecting);
    },
    { rootMargin: '80px' },
  );
  return observer;
}

export function useOnScreen(ref: RefObject<Element | null>, enabled: boolean): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof IntersectionObserver === 'undefined') return;
    const io = sharedObserver();
    listeners.set(element, setVisible);
    io.observe(element);
    return () => {
      io.unobserve(element);
      listeners.delete(element);
    };
  }, [ref, enabled]);
  return enabled && visible;
}
