/**
 * The live screens of a topic load one after another, the nearest to the
 * reader first (docs/plans/guide-live-screens.md, 2.3). Side by side they
 * share one processor and one connection, so on a slow phone the first of
 * four was ready no sooner than the last.
 */
interface Screen {
  el: Element;
  start: () => void;
}
const waiting = new Set<Screen>();
const loading = new Set<Screen>();

/** So close to the reader a screen gets in line, in pixels: about two phones away. */
const NEAR = 1500;
/** A screen that has not said anything for so long holds up nobody else. */
const PATIENCE_MS = 20_000;

/** How far it is from what the reader sees; 0: in view. */
function distance({ el }: Screen) {
  const { top, bottom } = el.getBoundingClientRect();
  return Math.max(0, top - window.innerHeight, -bottom);
}

function next() {
  const [nearest] = [...waiting].sort((a, b) => distance(a) - distance(b));
  if (!nearest) return;
  // What the reader looks at does not wait for something further down.
  const ahead = distance(nearest) === 0 && [...loading].every((s) => distance(s) > 0);
  if (loading.size && !ahead) return;
  waiting.delete(nearest);
  loading.add(nearest);
  nearest.start();
}

/**
 * Gets a screen in line once the reader is near it, and calls `start` when it
 * is its turn. The returned function gives the turn on: the screen is ready,
 * failed or gone.
 */
export function takeTurn(el: Element, start: () => void): () => void {
  let patience: ReturnType<typeof setTimeout> | undefined;
  const screen: Screen = {
    el,
    start: () => {
      patience = setTimeout(done, PATIENCE_MS);
      start();
    },
  };
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      waiting.add(screen);
      next();
    },
    { rootMargin: `${NEAR}px 0px` },
  );
  const inView = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting && waiting.has(screen)) next();
  });
  near.observe(el);
  inView.observe(el);

  function done() {
    clearTimeout(patience);
    near.disconnect();
    inView.disconnect();
    waiting.delete(screen);
    if (loading.delete(screen)) next();
  }
  return done;
}
