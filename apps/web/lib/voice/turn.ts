/**
 * One sound at a time: whoever starts one says how it stops, and whatever was
 * heard before stops first (a voice message, the soundscape, a recording).
 */
let current: (() => void) | null = null;

export function takeTurn(stop: () => void): () => void {
  const before = current;
  current = stop;
  if (before && before !== stop) before();
  return () => {
    if (current === stop) current = null;
  };
}
