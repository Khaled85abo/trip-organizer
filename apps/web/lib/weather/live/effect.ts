import { seeded, type AmbientEffect, type AmbientFrame } from '@/lib/theme/ambient/engine';
import {
  fullCounts,
  LightningClock,
  liveSystems,
  liveTargets,
  plateGeometry,
  type LiveParams,
  type LiveSystem,
  type PlateGeometry,
} from './plan';

/**
 * The live weather layer (docs/plans/weather-scenes.md, 2.4 and 3.2), on the
 * ambient engine: rain and drizzle in three depths with rings on the water,
 * sleet, snow with soft close flakes and frost low down, the season's leaves
 * or petals on the wind, stars with a rare shooting star, drifting clouds,
 * fog bands, glints and night shimmer on the water, lamp halos in fog, and
 * soft lightning. Each system eases to its new strength over 600 ms when the
 * state changes, so particles change with the plate's crossfade. Sprites are
 * drawn once per size; a frame is mostly `drawImage` and one path per depth.
 */
export interface WeatherEffect extends AmbientEffect {
  update(params: LiveParams): void;
}

interface Particle {
  x: number;
  y: number;
  /** 0 far, 1 middle, 2 near. */
  z: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  spin: number;
  tone: number;
  /** Rings: when it started (ms); shooting star: unused. */
  born: number;
}

type Sprite = HTMLCanvasElement | null;

function sprite(size: number, paint: (ctx: CanvasRenderingContext2D, s: number) => void): Sprite {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.max(2, Math.ceil(size));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  paint(ctx, canvas.width);
  return canvas;
}

const softDot = (color: string) => (ctx: CanvasRenderingContext2D, s: number) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, color);
  g.addColorStop(
    0.45,
    color.replace(/[\d.]+\)$/, (a) => `${Number(a.slice(0, -1)) * 0.7})`),
  );
  g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
};

const leafTones: Record<string, string[]> = {
  spring: ['#ffb8d2', '#ffd4e3', '#f68db5'],
  summer: ['#57b85a', '#86d06a', '#2f8f4e'],
  autumn: ['#f3922c', '#f7c04a', '#d6532a'],
  winter: ['#ffffff', '#eef5ff', '#dde9fb'],
};

function leafSprite(color: string, season: string, size: number): Sprite {
  return sprite(size, (ctx, s) => {
    ctx.translate(s / 2, s / 2);
    if (season === 'winter') {
      // Snow grains: small and round.
      softDot('rgba(255,255,255,0.95)')(ctx, s * 0.5);
      return;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    if (season === 'spring') {
      // A petal: rounded with a notch.
      ctx.moveTo(0, -s * 0.42);
      ctx.bezierCurveTo(s * 0.42, -s * 0.38, s * 0.36, s * 0.3, 0, s * 0.42);
      ctx.bezierCurveTo(-s * 0.36, s * 0.3, -s * 0.42, -s * 0.38, 0, -s * 0.42);
    } else {
      ctx.moveTo(-s * 0.45, 0);
      ctx.bezierCurveTo(-s * 0.2, -s * 0.28, s * 0.2, -s * 0.28, s * 0.45, 0);
      ctx.bezierCurveTo(s * 0.2, s * 0.28, -s * 0.2, s * 0.28, -s * 0.45, 0);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, -s * 0.05);
    ctx.lineTo(s * 0.3, -s * 0.05);
    ctx.stroke();
  });
}

function cloudSprite(size: number, night: boolean): Sprite {
  return sprite(size, (ctx, s) => {
    const puffs: [number, number, number][] = [
      [0.3, 0.58, 0.22],
      [0.5, 0.45, 0.28],
      [0.7, 0.58, 0.22],
      [0.42, 0.62, 0.2],
      [0.6, 0.64, 0.2],
    ];
    const colour = night ? '200,212,240' : '255,255,255';
    for (const [x, y, r] of puffs) {
      const g = ctx.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
      g.addColorStop(0, `rgba(${colour},0.9)`);
      g.addColorStop(0.6, `rgba(${colour},0.5)`);
      g.addColorStop(1, `rgba(${colour},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
  });
}

export function createWeatherEffect(
  initial: LiveParams,
  opts: { still?: boolean } = {},
): WeatherEffect {
  let params = initial;
  let targets = liveTargets(params);
  const level: Record<LiveSystem, number> = Object.fromEntries(
    liveSystems.map((s) => [s, targets[s] ?? 0]),
  ) as Record<LiveSystem, number>;
  const pools = {} as Record<LiveSystem, Particle[]>;
  let geometry: PlateGeometry = { skyBottom: 0, skyline: 0, water: 0, waterEnd: 0 };
  let sprites: {
    flake: Sprite;
    bokeh: Sprite;
    star: Sprite;
    glint: Sprite;
    warm: Sprite;
    halo: Sprite;
    cloud: Sprite;
    fog: Sprite;
    leaves: Sprite[];
    leafSize: number;
  } | null = null;
  let spriteKey = '';
  let lightning = new LightningClock(seeded(11));
  let shootingAt = 9000;
  let sized = { width: 0, height: 0, dpr: 1 };

  const windSign = () => (params.rtl ? -1 : 1);

  const makeSprites = (dpr: number) => {
    const key = `${dpr}|${params.season}|${params.light}`;
    if (key === spriteKey && sprites) return;
    spriteKey = key;
    const night = params.light === 'night';
    const leafSize = 16 * dpr;
    sprites = {
      flake: sprite(8 * dpr, softDot('rgba(255,255,255,0.95)')),
      bokeh: sprite(26 * dpr, softDot('rgba(255,255,255,0.55)')),
      star: sprite(7 * dpr, softDot('rgba(255,250,230,1)')),
      glint: sprite(10 * dpr, softDot('rgba(255,255,255,0.95)')),
      warm: sprite(10 * dpr, softDot('rgba(255,214,140,0.95)')),
      halo: sprite(120 * dpr, softDot('rgba(255,205,130,0.55)')),
      cloud: cloudSprite(220 * dpr, night),
      fog: sprite(256 * dpr, softDot(night ? 'rgba(190,205,240,0.5)' : 'rgba(250,252,255,0.7)')),
      leaves: (leafTones[params.season] ?? leafTones.summer!).map((c) =>
        leafSprite(c, params.season, leafSize),
      ),
      leafSize,
    };
  };

  const setup = ({ width, height, dpr, quality }: AmbientFrame) => {
    sized = { width, height, dpr };
    geometry = plateGeometry(width / dpr, height / dpr);
    geometry = {
      skyBottom: geometry.skyBottom * dpr,
      skyline: geometry.skyline * dpr,
      water: geometry.water * dpr,
      waterEnd: geometry.waterEnd * dpr,
    };
    makeSprites(dpr);
    for (const system of liveSystems) {
      const random = seeded(liveSystems.indexOf(system) * 97 + 5);
      const count = Math.max(
        system === 'lightning' ? 1 : 0,
        Math.round(fullCounts[system] * quality),
      );
      pools[system] = Array.from({ length: count }, () => spawn(system, random, true));
    }
  };

  function spawn(system: LiveSystem, random: () => number, anywhere: boolean): Particle {
    const { width, height, dpr } = sized;
    const z = Math.floor(random() * 3);
    const p: Particle = {
      x: random() * width,
      y: anywhere ? random() * height : 0,
      z,
      vx: 0,
      vy: 0,
      size: 1,
      phase: random() * Math.PI * 2,
      spin: (random() - 0.5) * 0.004,
      tone: Math.floor(random() * 3),
      born: -1e9,
    };
    switch (system) {
      case 'rain':
        p.vy = (0.9 + z * 0.35 + random() * 0.2) * dpr;
        p.size = (10 + z * 9) * dpr;
        if (!anywhere) p.y = -p.size;
        break;
      case 'sleet':
        p.vy = (0.32 + z * 0.12) * dpr;
        p.size = (2.2 + z * 1.4) * dpr;
        if (!anywhere) p.y = -10 * dpr;
        break;
      case 'snow':
        p.vy = (0.035 + z * 0.03 + random() * 0.02) * dpr;
        p.size = (z === 2 ? 7 + random() * 6 : 2 + z * 1.6 + random()) * dpr;
        if (!anywhere) p.y = -p.size * 2;
        break;
      case 'frost':
        p.y = height * (0.86 + random() * 0.13);
        p.size = (1 + random() * 1.5) * dpr;
        break;
      case 'leaves':
        p.size = (0.55 + random() * 0.6) * dpr;
        p.vx = (0.05 + random() * 0.09) * dpr;
        p.vy = (0.012 + random() * 0.03) * dpr;
        if (!anywhere) {
          p.x = windSign() > 0 ? -sprites!.leafSize : width + sprites!.leafSize;
          p.y = random() * height * 0.85;
        }
        break;
      case 'stars':
        p.y = random() * Math.max(1, geometry.skyBottom * 1.15);
        p.size = (0.6 + random() * 1.4) * dpr;
        p.vx = 0.0007 + random() * 0.0015;
        break;
      case 'clouds':
        p.y = (0.02 + random() * 0.85) * Math.max(1, geometry.skyBottom);
        p.size = (0.8 + random() * 0.9) * dpr;
        p.vx = (0.004 + random() * 0.006) * dpr;
        break;
      case 'fog':
        p.y = height * (0.12 + random() * 0.8);
        p.size = (0.9 + random() * 0.6) * width;
        p.vx = (0.006 + random() * 0.01) * dpr;
        break;
      case 'glints':
      case 'shimmer':
        p.y = geometry.water + random() * (geometry.waterEnd - geometry.water) * 0.6;
        p.size = (1 + random() * 1.6) * dpr;
        p.vx = 0.0008 + random() * 0.0012;
        break;
      case 'rings':
        p.y = geometry.water + random() * (geometry.waterEnd - geometry.water) * 0.7;
        p.born = -random() * 2000;
        break;
      case 'halos':
        p.x = width * (0.08 + 0.84 * random());
        p.y = geometry.skyline + (random() - 0.5) * 12 * dpr;
        p.size = (0.6 + random() * 0.6) * dpr;
        break;
      case 'lightning':
        break;
    }
    return p;
  }

  const shown = (system: LiveSystem) => {
    const pool = pools[system] ?? [];
    return Math.round(pool.length * Math.min(1, level[system]));
  };

  const draw = (frame: AmbientFrame, t: number, dt: number) => {
    const { ctx, width, height, dpr } = frame;
    // Ease every system toward its target: 600 ms from nothing to full.
    for (const system of liveSystems) {
      const goal = targets[system] ?? 0;
      const step = opts.still ? 1 : dt / 600;
      level[system] += Math.max(-step, Math.min(step, goal - level[system]));
    }
    if (!sprites) return;
    const night = params.light === 'night';
    const sign = windSign();
    const random = Math.random;
    const move = !opts.still;

    // Clouds and fog bands first: they sit behind the falling things.
    if (level.clouds > 0.01 && sprites.cloud) {
      const n = shown('clouds');
      ctx.globalAlpha = (night ? 0.4 : 0.6) * Math.min(1, level.clouds * 1.5);
      for (let i = 0; i < n; i++) {
        const c = pools.clouds[i]!;
        if (move) c.x += c.vx * dt * sign;
        const w = 220 * c.size * 1.6;
        if (c.x > width + w) c.x = -w;
        if (c.x < -w) c.x = width + w;
        ctx.drawImage(sprites.cloud, c.x - w / 2, c.y - w * 0.3, w, w * 0.6);
      }
      ctx.globalAlpha = 1;
    }

    if (level.fog > 0.01 && sprites.fog) {
      const n = shown('fog');
      for (let i = 0; i < n; i++) {
        const f = pools.fog[i]!;
        if (move) f.x += f.vx * dt * sign;
        if (f.x > width + f.size / 2) f.x = -f.size / 2;
        if (f.x < -f.size / 2) f.x = width + f.size / 2;
        const bob = Math.sin(t * 0.00025 + f.phase) * 18 * dpr;
        ctx.globalAlpha = (night ? 0.3 : 0.42) * level.fog;
        ctx.drawImage(
          sprites.fog,
          f.x - f.size / 2,
          f.y + bob - f.size * 0.09,
          f.size,
          f.size * 0.18,
        );
      }
      ctx.globalAlpha = 1;
    }

    if (level.stars > 0.01 && sprites.star) {
      const n = shown('stars');
      for (let i = 0; i < n; i++) {
        const s = pools.stars[i]!;
        const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.vx + s.phase)) ** 3;
        ctx.globalAlpha = twinkle * level.stars;
        const d = s.size * 3;
        ctx.drawImage(sprites.star, s.x - d / 2, s.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
      // A rare shooting star across the sky.
      if (move && level.stars > 0.5) {
        if (t > shootingAt + 900) shootingAt = t + 14_000 + random() * 10_000;
        const k = (t - shootingAt) / 900;
        if (k >= 0 && k <= 1) {
          const x0 = width * (sign > 0 ? 0.2 : 0.8);
          const x = x0 + sign * k * width * 0.45;
          const y = geometry.skyBottom * (0.2 + k * 0.35);
          const g = ctx.createLinearGradient(x, y, x - sign * 90 * dpr, y - 30 * dpr);
          g.addColorStop(0, `rgba(255,250,235,${0.9 * (1 - k)})`);
          g.addColorStop(1, 'rgba(255,250,235,0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.6 * dpr;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - sign * 90 * dpr, y - 30 * dpr);
          ctx.stroke();
        }
      }
    }

    if (level.halos > 0.01 && sprites.halo) {
      const n = shown('halos');
      for (let i = 0; i < n; i++) {
        const h = pools.halos[i]!;
        ctx.globalAlpha = level.halos * (0.55 + 0.25 * Math.sin(t * 0.0011 + h.phase));
        const d = 120 * h.size;
        ctx.drawImage(sprites.halo, h.x - d / 2, h.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    }

    // On the water: glints by day, warm shimmer at night, rings in the rain.
    for (const system of ['glints', 'shimmer'] as const) {
      const img = system === 'glints' ? sprites.glint : sprites.warm;
      if (level[system] < 0.01 || !img) continue;
      const n = shown(system);
      for (let i = 0; i < n; i++) {
        const g = pools[system][i]!;
        const a = Math.max(0, Math.sin(t * g.vx + g.phase)) ** (system === 'glints' ? 6 : 2);
        if (a < 0.03) continue;
        ctx.globalAlpha = a * level[system] * (system === 'glints' ? 0.9 : 0.7);
        const w = g.size * (system === 'glints' ? 5 : 7);
        ctx.drawImage(img, g.x - w / 2, g.y - g.size, w, g.size * 2);
      }
      ctx.globalAlpha = 1;
    }
    if (level.rings > 0.01) {
      const n = shown('rings');
      ctx.strokeStyle = night ? 'rgba(210,220,255,0.5)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1 * dpr;
      for (let i = 0; i < n; i++) {
        const r = pools.rings[i]!;
        let age = t - r.born;
        if (age > 1100 && move) {
          r.born = t + random() * 600;
          r.x = random() * width;
          age = t - r.born;
        }
        if (age < 0) continue;
        const k = opts.still ? 0.4 : age / 1100;
        ctx.globalAlpha = (1 - k) * level.rings;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, (2 + k * 14) * dpr, (0.6 + k * 3.5) * dpr, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Rain: one path per depth, leaning with the wind.
    if (level.rain > 0.01) {
      const n = shown('rain');
      const lean = ((params.leanDeg + 6) * Math.PI) / 180;
      const dx = Math.tan(lean) * sign;
      const light = (params.intensity ?? 'light') === 'light' && params.condition === 'rain';
      for (let z = 0; z < 3; z++) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const p = pools.rain[i]!;
          if (p.z !== z) continue;
          if (move) {
            p.y += p.vy * dt * (light ? 0.75 : 1);
            p.x += p.vy * dt * dx;
            if (p.y > height + p.size) {
              p.y = -p.size;
              p.x = random() * (width + 200 * dpr) - (sign > 0 ? 200 * dpr : 0);
            }
          }
          const len = p.size * (light ? 0.5 : 0.8 + 0.4 * level.rain);
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - dx * len, p.y - len);
        }
        ctx.strokeStyle = night
          ? `rgba(225,230,255,${0.16 + z * 0.12})`
          : `rgba(255,255,255,${0.2 + z * 0.14})`;
        ctx.lineWidth = (light ? 0.7 : 0.9 + z * 0.35) * dpr;
        ctx.stroke();
      }
    }

    if (level.sleet > 0.01 && sprites.flake) {
      const n = shown('sleet');
      ctx.globalAlpha = 0.75 * level.sleet;
      for (let i = 0; i < n; i++) {
        const p = pools.sleet[i]!;
        if (move) {
          p.y += p.vy * dt;
          p.x += p.vy * dt * Math.tan((params.leanDeg * Math.PI) / 180) * sign;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = random() * width;
          }
        }
        ctx.drawImage(sprites.flake, p.x - p.size, p.y - p.size * 1.3, p.size * 2, p.size * 2.6);
      }
      ctx.globalAlpha = 1;
    }

    if (level.snow > 0.01 && sprites.flake && sprites.bokeh) {
      const n = shown('snow');
      const drift = (params.windMs / 12) * sign;
      for (let i = 0; i < n; i++) {
        const p = pools.snow[i]!;
        if (move) {
          p.y += p.vy * dt;
          p.x += (drift * (0.04 + p.z * 0.02) + Math.sin(t * 0.0012 + p.phase) * 0.012) * dt * dpr;
          if (p.y > height + p.size * 2) {
            p.y = -p.size * 2;
            p.x = random() * width;
          }
          if (p.x > width + 20 * dpr) p.x = -10 * dpr;
          if (p.x < -20 * dpr) p.x = width + 10 * dpr;
        }
        ctx.globalAlpha = level.snow * (p.z === 2 ? 0.55 : 0.75 + p.z * 0.1);
        const img = p.z === 2 ? sprites.bokeh : sprites.flake;
        const d = p.size * 2;
        ctx.drawImage(img, p.x - d / 2, p.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    }

    if (level.frost > 0.01 && sprites.glint) {
      const n = shown('frost');
      for (let i = 0; i < n; i++) {
        const f = pools.frost[i]!;
        const a = Math.max(0, Math.sin(t * 0.0015 + f.phase)) ** 4;
        ctx.globalAlpha = a * level.frost * 0.8;
        const d = f.size * 4;
        ctx.drawImage(sprites.glint, f.x - d / 2, f.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
    }

    // The season's leaves, petals or snow grains on the wind, down to the tab bar.
    if (level.leaves > 0.005 && sprites.leaves.length) {
      const n = shown('leaves');
      const gust = 1 + Math.max(0, params.windMs - 6) / 6;
      for (let i = 0; i < n; i++) {
        const p = pools.leaves[i]!;
        if (move) {
          p.x += p.vx * dt * gust * sign;
          p.y += (p.vy + Math.sin(t * 0.002 + p.phase) * 0.02 * dpr) * dt;
          p.phase += p.spin * dt;
          if (p.x > width + 40 * dpr || p.x < -40 * dpr || p.y > height + 40 * dpr) {
            Object.assign(p, spawn('leaves', random, false));
          }
        }
        const img = sprites.leaves[p.tone] ?? sprites.leaves[0];
        if (!img) continue;
        const flip = Math.cos(t * 0.003 + p.phase * 3);
        const angle = p.phase * 2;
        const s = p.size;
        ctx.globalAlpha = night ? 0.55 : 0.95;
        ctx.setTransform(
          Math.cos(angle) * s,
          Math.sin(angle) * s * flip,
          -Math.sin(angle) * s,
          Math.cos(angle) * s * flip,
          p.x,
          p.y,
        );
        ctx.drawImage(img, -sprites.leafSize / 2, -sprites.leafSize / 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
    }

    // Lightning: a soft flash of the sky, never under reduced motion.
    if (level.lightning > 0.5 && move) {
      const flash = lightning.at(t);
      if (flash > 0) {
        const g = ctx.createLinearGradient(0, 0, 0, height);
        g.addColorStop(0, `rgba(235,240,255,${0.34 * flash})`);
        g.addColorStop(0.5, `rgba(235,240,255,${0.18 * flash})`);
        g.addColorStop(1, 'rgba(235,240,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }
    }
  };

  return {
    setup,
    draw,
    update(next) {
      const resprite = next.season !== params.season || next.light !== params.light;
      params = next;
      targets = liveTargets(params);
      if (resprite && sized.width) {
        spriteKey = '';
        makeSprites(sized.dpr);
      }
      if (targets.lightning) lightning = new LightningClock(seeded(11), performance.now());
    },
  };
}
