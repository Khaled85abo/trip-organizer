import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeTurn } from './turns';

/** The observers the turns set up, told by hand what comes near and into view. */
interface Watch {
  el: Element;
  near: boolean;
  tell: () => void;
}
let watches: Watch[];
let ends: (() => void)[];

/** A screen so many pixels below the top of an 800-pixel window. */
function screenAt(top: number) {
  const el = document.createElement('div');
  const place = { top };
  el.getBoundingClientRect = () => ({ top: place.top, bottom: place.top + 600 }) as DOMRect;
  const start = vi.fn();
  const end = takeTurn(el, start);
  ends.push(end);
  const tell = (near: boolean) =>
    watches.filter((w) => w.el === el && w.near === near).forEach((w) => w.tell());
  return {
    start,
    end,
    comesNear: () => tell(true),
    scrolledTo: (y: number) => {
      place.top = y;
      tell(false);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('innerHeight', 800);
  watches = [];
  ends = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: (entries: { isIntersecting: boolean }[]) => void,
        private options?: { rootMargin?: string },
      ) {}
      observe(el: Element) {
        const tell = () => this.callback([{ isIntersecting: true }]);
        watches.push({ el, near: Boolean(this.options?.rootMargin), tell });
      }
      disconnect() {}
    },
  );
});
afterEach(() => {
  ends.forEach((end) => end());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the live screens of a topic', () => {
  it('start one after another, the nearest first', () => {
    const [first, third, second] = [screenAt(100), screenAt(2000), screenAt(1200)];
    [first, third, second].forEach((s) => s.comesNear());
    expect(first.start).toHaveBeenCalledOnce();
    expect(second.start).not.toHaveBeenCalled();
    first.end();
    expect(second.start).toHaveBeenCalledOnce();
    expect(third.start).not.toHaveBeenCalled();
    second.end();
    expect(third.start).toHaveBeenCalledOnce();
  });

  it('wait until the reader is near', () => {
    const far = screenAt(5000);
    expect(far.start).not.toHaveBeenCalled();
    far.comesNear();
    expect(far.start).toHaveBeenCalledOnce();
  });

  it('do not wait for one that the reader has scrolled past', () => {
    const [passed, seen] = [screenAt(100), screenAt(1500)];
    passed.comesNear();
    seen.comesNear();
    passed.scrolledTo(-1300);
    seen.scrolledTo(100);
    expect(seen.start).toHaveBeenCalledOnce();
  });

  it('are not held up by one that never answers, or that is gone', () => {
    const [silent, next, last] = [screenAt(100), screenAt(900), screenAt(1600)];
    [silent, next, last].forEach((s) => s.comesNear());
    vi.advanceTimersByTime(20_000);
    expect(next.start).toHaveBeenCalledOnce();
    // Gone while it waited: never started, and the line moves on.
    last.end();
    next.end();
    expect(last.start).not.toHaveBeenCalled();
  });
});
