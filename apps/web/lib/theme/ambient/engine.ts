import { detectTier, QualityController, tierQuality } from './quality';

export interface AmbientFrame {
  ctx: CanvasRenderingContext2D;
  /** Canvas size in device pixels. */
  width: number;
  height: number;
  dpr: number;
  colors: string[];
  dark: boolean;
  /** 0.2–1: scale particle counts by this. */
  quality: number;
}

export interface AmbientEffect {
  /** Called on start and whenever the canvas size or quality changes. */
  setup(frame: AmbientFrame): void;
  draw(frame: AmbientFrame, timeMs: number, dtMs: number): void;
}

/**
 * The in-house Canvas 2D engine for ambient layers. One loop per canvas,
 * paused while the tab is hidden, device-pixel ratio capped, and quality
 * adapted to keep each frame inside the budget. `still` draws one frame and
 * no loop (reduced motion: a frozen frame of the particles); it redraws on resize.
 * Outside production the canvas carries its draw cost (`data-frame-ms`) for measuring.
 */
export function startAmbient(
  canvas: HTMLCanvasElement,
  effect: AmbientEffect,
  { colors, dark, still = false }: { colors: string[]; dark: boolean; still?: boolean },
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => undefined;

  const nav = navigator as Navigator & { deviceMemory?: number };
  const tier = detectTier(nav);
  const controller = new QualityController(tierQuality[tier]);
  const dpr = Math.min(window.devicePixelRatio || 1, tier === 'high' ? 2 : 1.5);

  const frame: AmbientFrame = {
    ctx,
    width: 0,
    height: 0,
    dpr,
    colors,
    dark,
    quality: controller.quality,
  };
  let raf = 0;
  let last = performance.now();
  let lastQuality = frame.quality;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    frame.width = Math.max(1, Math.round(rect.width * dpr));
    frame.height = Math.max(1, Math.round(rect.height * dpr));
    canvas.width = frame.width;
    canvas.height = frame.height;
    effect.setup(frame);
    if (still) {
      ctx.clearRect(0, 0, frame.width, frame.height);
      effect.draw(frame, 0, 0);
    }
  };
  const measure = process.env.NODE_ENV !== 'production';
  let frames = 0;

  const loop = (now: number) => {
    const dt = Math.min(64, now - last);
    last = now;
    const start = performance.now();
    ctx.clearRect(0, 0, frame.width, frame.height);
    effect.draw(frame, now, dt);
    frame.quality = controller.record(performance.now() - start);
    if (measure && ++frames % 30 === 0) {
      canvas.dataset.frameMs = controller.averageMs.toFixed(3);
      canvas.dataset.quality = frame.quality.toFixed(2);
    }
    if (Math.abs(frame.quality - lastQuality) > 0.05) {
      lastQuality = frame.quality;
      effect.setup(frame);
    }
    raf = requestAnimationFrame(loop);
  };

  const onVisibility = () => {
    if (still) return;
    cancelAnimationFrame(raf);
    if (!document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  document.addEventListener('visibilitychange', onVisibility);
  if (!still && !document.hidden) raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    ctx.clearRect(0, 0, frame.width, frame.height);
  };
}

/** Deterministic pseudo-random numbers, so effects look the same on every load. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${a}`;
}
