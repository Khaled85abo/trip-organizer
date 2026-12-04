import { seeded, withAlpha, type AmbientEffect } from '../engine';

/**
 * Archipelago: a slow wave line along the bottom edge and light glints on
 * the water (docs/05-design-system.md#archipelago-skärgård).
 */
interface Glint {
  x: number;
  y: number;
  phase: number;
  speed: number;
  size: number;
}

let glints: Glint[] = [];

const waves: AmbientEffect = {
  setup({ width, height, dpr, quality }) {
    const random = seeded(7);
    const count = Math.round(18 * quality);
    glints = Array.from({ length: count }, () => ({
      x: random() * width,
      y: height * (0.84 + random() * 0.14),
      phase: random() * Math.PI * 2,
      speed: 0.0006 + random() * 0.0009,
      size: (1 + random() * 1.6) * dpr,
    }));
  },

  draw({ ctx, width, height, dpr, colors, dark }, t) {
    const base = height * 0.86;
    const layers = [
      { amp: 10, len: 0.0035, speed: 0.00025, offset: 0, alpha: dark ? 0.3 : 0.22 },
      { amp: 14, len: 0.0024, speed: -0.00018, offset: 16, alpha: dark ? 0.2 : 0.14 },
      { amp: 8, len: 0.005, speed: 0.00035, offset: 30, alpha: dark ? 0.14 : 0.1 },
    ];

    layers.forEach((layer, i) => {
      const color = colors[i % Math.max(1, colors.length)] ?? '#0E4C6E';
      const y0 = base + layer.offset * dpr;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width + 8; x += 8 * dpr) {
        const y = y0 + Math.sin(x * (layer.len / dpr) + t * layer.speed + i) * layer.amp * dpr;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = withAlpha(color, layer.alpha * 0.5);
      ctx.fill();
      ctx.strokeStyle = withAlpha(color, layer.alpha);
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();
    });

    const glintColor = colors[colors.length - 1] ?? '#FFFFFF';
    for (const g of glints) {
      const a = Math.max(0, Math.sin(t * g.speed + g.phase)) ** 6;
      if (a < 0.02) continue;
      ctx.fillStyle = withAlpha(glintColor, a * (dark ? 0.7 : 0.9));
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, g.size * 2.2, g.size * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

export default waves;
