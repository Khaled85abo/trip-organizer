import { seeded, withAlpha, type AmbientEffect } from '../engine';

/**
 * Winter Aurora: a slowly shifting aurora, twinkling stars and soft snowfall
 * (docs/05-design-system.md#winter-aurora-norrsken).
 *
 * The aurora is drawn into a canvas at 1/8 resolution and scaled up, which
 * blurs it into soft curtains for a fraction of the cost of a blur filter.
 */
interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}
interface Flake {
  x: number;
  y: number;
  r: number;
  fall: number;
  drift: number;
  phase: number;
}

const SCALE = 8;
let stars: Star[] = [];
let flakes: Flake[] = [];
let glow: HTMLCanvasElement | null = null;
/** One pre-rendered vertical gradient strip per ribbon, stamped per column. */
let strips: HTMLCanvasElement[] = [];

function makeStrip(color: string, depth: number, peak: number): HTMLCanvasElement {
  const strip = document.createElement('canvas');
  strip.width = 1;
  strip.height = Math.max(1, Math.round(depth));
  const c = strip.getContext('2d')!;
  const gradient = c.createLinearGradient(0, 0, 0, strip.height);
  gradient.addColorStop(0, withAlpha(color, 0));
  gradient.addColorStop(0.15, withAlpha(color, peak));
  gradient.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1, strip.height);
  return strip;
}

const aurora: AmbientEffect = {
  setup({ width, height, dpr, quality, colors, dark }) {
    const random = seeded(42);
    stars = Array.from({ length: Math.round(90 * quality) }, () => ({
      x: random() * width,
      y: random() * height * 0.65,
      r: (0.5 + random() * 0.9) * dpr,
      phase: random() * Math.PI * 2,
      speed: 0.0008 + random() * 0.0016,
    }));
    flakes = Array.from({ length: Math.round(40 * quality) }, () => ({
      x: random() * width,
      y: random() * height,
      r: (0.8 + random() * 1.6) * dpr,
      fall: (0.012 + random() * 0.025) * dpr,
      drift: (4 + random() * 10) * dpr,
      phase: random() * Math.PI * 2,
    }));
    glow ??= document.createElement('canvas');
    glow.width = Math.max(1, Math.ceil(width / SCALE));
    glow.height = Math.max(1, Math.ceil(height / SCALE));
    strips = colors
      .slice(0, 3)
      .map((color, i) => makeStrip(color, glow!.height * (0.26 + i * 0.04), dark ? 0.32 : 0.14));
  },

  draw({ ctx, width, height, dpr, colors, dark }, t, dt) {
    const snow = colors[colors.length - 1] ?? '#EAF2FF';

    if (dark) {
      for (const s of stars) {
        const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(t * s.speed + s.phase)) ** 2;
        ctx.fillStyle = withAlpha(snow, twinkle * 0.8);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const g = glow?.getContext('2d');
    if (glow && g) {
      const w = glow.width;
      const h = glow.height;
      const cssWidth = width / dpr;
      g.clearRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      strips.forEach((strip, i) => {
        // Wave frequency per CSS pixel, so curtains ripple at any screen width.
        const k1 = (Math.PI * 2 * (1.3 + i * 0.4)) / cssWidth;
        const k2 = (Math.PI * 2 * 0.55) / cssWidth;
        const top = h * (0.14 + i * 0.07);
        const edge = (x: number) => {
          const cx = (x * SCALE) / dpr;
          return (
            top +
            Math.sin(cx * k1 + t * 0.00012 * (i + 1) + i * 1.7) * h * 0.05 +
            Math.sin(cx * k2 - t * 0.00006 + i) * h * 0.04
          );
        };
        for (let x = 0; x < w; x++) {
          // Brightness drifts along the curtain, like real aurora folds.
          g.globalAlpha = 0.6 + 0.4 * Math.sin(x * 0.35 + t * 0.0004 * (i + 1));
          g.drawImage(strip, x, edge(x));
        }
      });
      g.globalAlpha = 1;
      ctx.save();
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(glow, 0, 0, width, height);
      ctx.restore();
    }

    for (const f of flakes) {
      f.y += f.fall * dt;
      if (f.y > height + f.r) f.y = -f.r;
      const x = (f.x + Math.sin(t * 0.0004 + f.phase) * f.drift + width) % width;
      ctx.fillStyle = withAlpha(dark ? snow : '#6F7CA3', dark ? 0.55 : 0.25);
      ctx.beginPath();
      ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

export default aurora;
