/**
 * Temporary weather plates (docs/plans/weather-scenes.md#55-until-organizers-paint-them):
 * the twelve plates of a scene set, cut from the six-panel sheets in
 * `design/weather-scenes/` until organizers upload painted ones.
 *
 * - Stockholm: the six strips of `Stockholm Waterfront Through Six Seasons.png`
 *   (summer, rain, snow, storm, fog, autumn). Writes `public/weather/temporary/`
 *   (`<plate>.webp`, 1290 px wide, and `<plate>-780.webp`): the weather gallery
 *   and the guide show them, and the demo trip's set is made from them.
 * - Aleppo and Damascus: the six panels of `Aleppo Six Weather Moods Over the
 *   Citadel.png` and `Damascus Mosque Through Every Season.png` (sun, rain,
 *   snow, storm, night, spring). The weather badge painted into each panel
 *   (icon and temperature) is painted over with the sky around it: the app
 *   draws its own. Writes `scripts/scene-plates/<city>/<plate>.webp` at the
 *   repository's root, which `npm run seed:trips` uploads.
 *
 * Each panel becomes a tall 1290 × 2796 plate: the city across the upper part,
 * the sky stretched upward and the water (or wet square) and a soft haze
 * downward in the panel's own colours. A plate the sheet has no panel for is
 * graded from a close one: night from day with lit windows (and, when clear,
 * code-drawn stars), autumn from summer with the trees turned, fog from rain
 * under a mist. Soft on phones (the panels are 238 to 510 px high), but enough
 * to build and review the scene.
 *
 * Run: npm run weather:plates -w @trip-organizer/web [-- aleppo damascus]
 * (every city when none is named).
 */
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type Sharp } from 'sharp';
import { scenePlates, type ScenePlate } from '@trip-organizer/shared';

const here = dirname(fileURLToPath(import.meta.url));
const SHEETS = join(here, '../../../design/weather-scenes');

const W = 1290;
const H = 2796;

type Rect = { left: number; top: number; width: number; height: number };
type Mood = 'summer' | 'rain' | 'snow' | 'storm' | 'fog' | 'autumn' | 'night' | 'spring';

/**
 * A weather badge painted into a panel: the centre and radius of its glass
 * rim, in the panel's pixels, and the patch of clean sky whose clouds, rain,
 * flakes or stars are painted over it. The patch is stretched onto the
 * badge's square; give an axis high-to-low to mirror it.
 */
interface Badge {
  x: number;
  y: number;
  r: number;
  sky: { x: [number, number]; y: [number, number] };
}

interface Panel {
  rect: Rect;
  badge?: Badge;
}

/** Where a panel goes in the plate, and what is carried beyond its edges. */
interface Layout {
  /** Of the panel in the plate. */
  scale: number;
  /** A fraction across the panel (its landmark) and the fraction of the plate's width it lands at. */
  alignX: [number, number];
  /** A fraction down the panel (its waterline or ground) and the fraction of the plate's height it lands at. */
  alignY: [number, number];
  /** The top of the panel whose sky is stretched upward. */
  skyBand: number;
  /**
   * Averages that band across into this many columns first, so a tower or a
   * tree reaching the panel's top edge does not stretch into a streak.
   */
  skyColumns?: number;
  /**
   * The stretched sky's opacity down its height (to the panel's top and
   * 140 px into it). Fading in from the top leaves a plain gradient up there,
   * so what reaches the panel's top edge does not rise as a beam.
   */
  skyFade?: [number, number][];
  /** The panel below this fraction: water or a wet square, carried downward. */
  floorBand: number;
  /** The panel's opacity down its height, fading into the sky above and the floor below. */
  feather: [number, number][];
  /**
   * Columns left as painted, as fractions of the panel's width (minarets): opaque
   * up to the panel's top edge, and never calmed.
   */
  keep?: [number, number][];
  /** Where the background's water colour, haze and lighter haze sit, as fractions of the plate. */
  stops: [number, number, number];
  /** Fractions down the panel of the lit town and of its reflection: where night plates glow. */
  lights: [number, number];
  /**
   * Screen the two glows together where they overlap. A tall panel needs it:
   * laid one over the other, the reflection's dark rim cuts an arc through
   * the town. Stockholm's plates were made without it and stay as they are.
   */
  blendLights?: boolean;
  /** Fraction down the panel of the skyline: the sky above it is calmed for drier plates. */
  skyline: number;
}

/** A plate and where its panel sits in it. */
interface Plate {
  png: Buffer;
  top: number;
  height: number;
}

interface Painter {
  day: (mood: Mood, calmSky?: boolean) => Promise<Plate>;
  night: (day: Promise<Plate>, stars: boolean) => Promise<Plate>;
  graded: (
    day: Promise<Plate>,
    modulate: Parameters<Sharp['modulate']>[0],
    overlay?: string,
  ) => Promise<Plate>;
  autumnal: (day: Promise<Plate>) => Promise<Plate>;
  foggy: (day: Promise<Plate>) => Promise<Plate>;
}

interface City {
  sheet: string;
  out: string;
  /** Also writes 780 px copies (the weather gallery and the guide show them). */
  small: boolean;
  panels: Partial<Record<Mood, Panel>>;
  /** Pixels trimmed from each edge of a cleaned panel: the sheet's rounded corners and border rows. */
  inset?: number;
  layout: Layout;
  plates: (p: Painter) => Record<ScenePlate, () => Promise<Plate>>;
}

/** The plates of Aleppo and Damascus, whose sheets have the same six moods. */
const levantPlates = ({ day, night, graded, autumnal, foggy }: Painter) => ({
  'bright-day-spring': () => day('spring'),
  'clear-day-summer': () => day('summer'),
  'bright-day-autumn': () => autumnal(day('summer')),
  'clear-day-winter': () =>
    graded(day('snow', true), { brightness: 1.03, saturation: 1.15 }, 'rgba(150,200,255,0.08)'),
  'overcast-day-green': () =>
    graded(day('rain', true), { brightness: 1.4, saturation: 0.45 }, 'rgba(235,238,244,0.18)'),
  'rain-day-green': () => day('rain'),
  'snow-day-winter': () => day('snow'),
  'fog-day': () => foggy(day('rain', true)),
  'storm-day': () => day('storm'),
  'clear-night-green': () => day('night'),
  'cloudy-night': () => night(day('rain', true), false),
  'snow-night-winter': () => night(day('snow'), false),
});

const cities: Record<string, City> = {
  stockholm: {
    sheet: 'Stockholm Waterfront Through Six Seasons.png',
    out: join(here, '../public/weather/temporary'),
    small: true,
    // Six strips, 2 columns × 3 rows, between white gutters.
    panels: {
      summer: { rect: { left: 0, top: 0, width: 1081, height: 238 } },
      rain: { rect: { left: 1088, top: 0, width: 1081, height: 238 } },
      snow: { rect: { left: 0, top: 243, width: 1081, height: 238 } },
      storm: { rect: { left: 1088, top: 243, width: 1081, height: 238 } },
      fog: { rect: { left: 0, top: 487, width: 1081, height: 238 } },
      autumn: { rect: { left: 1088, top: 487, width: 1081, height: 238 } },
    },
    // City Hall's tower (63 % across) at two thirds of the width; the waterline (82 % down) at 27 %.
    layout: {
      scale: 2.4,
      alignX: [0.63, 2 / 3],
      alignY: [0.82, 0.27],
      skyBand: 0.16,
      floorBand: 0.86,
      feather: [
        [0, 0],
        [0.16, 1],
        [0.86, 1],
        [1, 0],
      ],
      stops: [0.3, 0.5, 0.7],
      lights: [0.62, 0.95],
      skyline: 0.3,
    },
    plates: ({ day, night, graded }) => ({
      'bright-day-spring': () =>
        graded(day('summer'), { brightness: 1.04, saturation: 0.95 }, 'rgba(255,190,215,0.16)'),
      'clear-day-summer': () => day('summer'),
      'bright-day-autumn': () => day('autumn'),
      'clear-day-winter': () =>
        graded(day('snow'), { brightness: 1.03, saturation: 1.2 }, 'rgba(150,200,255,0.08)'),
      'overcast-day-green': () =>
        graded(day('rain'), { brightness: 1.4, saturation: 0.45 }, 'rgba(235,238,244,0.18)'),
      'rain-day-green': () => day('rain'),
      'snow-day-winter': () => day('snow'),
      'fog-day': () => day('fog'),
      'storm-day': () => day('storm'),
      'clear-night-green': () => night(day('summer'), true),
      'cloudy-night': () => night(day('rain'), false),
      'snow-night-winter': () => night(day('snow'), false),
    }),
  },
  aleppo: {
    sheet: 'Aleppo Six Weather Moods Over the Citadel.png',
    out: join(here, '../../../scripts/scene-plates/aleppo'),
    small: false,
    inset: 2,
    // Six square panels, 3 columns × 2 rows. Each badge sits in the top-right
    // sky; it is painted over with the sky to its left (in the storm, only
    // the clouds above the lightning; in spring, mirrored, short of the blossom).
    panels: {
      summer: {
        rect: { left: 0, top: 0, width: 508, height: 509 },
        badge: { x: 421, y: 83, r: 65, sky: { x: [186, 340], y: [3, 163] } },
      },
      rain: {
        rect: { left: 514, top: 0, width: 508, height: 509 },
        badge: { x: 422, y: 83, r: 64, sky: { x: [186, 340], y: [3, 163] } },
      },
      snow: {
        rect: { left: 1028, top: 0, width: 508, height: 509 },
        badge: { x: 422, y: 83, r: 65, sky: { x: [186, 340], y: [3, 163] } },
      },
      storm: {
        rect: { left: 0, top: 514, width: 508, height: 510 },
        badge: { x: 419, y: 83, r: 65, sky: { x: [186, 340], y: [3, 95] } },
      },
      night: {
        rect: { left: 514, top: 514, width: 509, height: 510 },
        badge: { x: 422, y: 83, r: 64, sky: { x: [186, 340], y: [3, 163] } },
      },
      spring: {
        rect: { left: 1028, top: 514, width: 508, height: 510 },
        badge: { x: 423, y: 83, r: 65, sky: { x: [340, 262], y: [3, 163] } },
      },
    },
    // The panel across the plate's full width from its top: the citadel at
    // about 17–27 %, the old town below it, the wet square at about 44 %.
    layout: {
      scale: 1290 / 504,
      alignX: [0.5, 0.5],
      alignY: [0, 0],
      skyBand: 0.16,
      floorBand: 0.9,
      feather: [
        [0, 1],
        [0.9, 1],
        [1, 0],
      ],
      keep: [
        [0.03, 0.09],
        [0.19, 0.25],
      ],
      stops: [0.47, 0.62, 0.8],
      lights: [0.75, 0.95],
      blendLights: true,
      skyline: 0.4,
    },
    plates: levantPlates,
  },
  damascus: {
    sheet: 'Damascus Mosque Through Every Season.png',
    out: join(here, '../../../scripts/scene-plates/damascus'),
    small: false,
    inset: 2,
    // Six wide panels, 2 columns × 3 rows. Each badge sits in the top-right
    // sky; it is painted over with the sky between it and the minaret, mirrored.
    panels: {
      summer: {
        rect: { left: 0, top: 0, width: 765, height: 337 },
        badge: { x: 677, y: 85, r: 68, sky: { x: [594, 524], y: [2, 135] } },
      },
      rain: {
        rect: { left: 772, top: 0, width: 764, height: 337 },
        badge: { x: 674, y: 85, r: 67, sky: { x: [594, 524], y: [2, 135] } },
      },
      snow: {
        rect: { left: 0, top: 343, width: 765, height: 332 },
        badge: { x: 677, y: 84, r: 68, sky: { x: [594, 524], y: [2, 135] } },
      },
      storm: {
        rect: { left: 772, top: 343, width: 764, height: 332 },
        badge: { x: 675, y: 83, r: 67, sky: { x: [594, 524], y: [2, 135] } },
      },
      night: {
        rect: { left: 0, top: 681, width: 765, height: 343 },
        badge: { x: 678, y: 88, r: 67, sky: { x: [594, 524], y: [2, 135] } },
      },
      spring: {
        rect: { left: 772, top: 681, width: 764, height: 343 },
        badge: { x: 675, y: 89, r: 68, sky: { x: [594, 524], y: [2, 135] } },
      },
    },
    // The Umayyad Mosque's minaret (65.5 % across) at two thirds of the width;
    // the foot of the arcades (82 % down) at 31 %.
    layout: {
      scale: 1.95,
      alignX: [0.655, 2 / 3],
      alignY: [0.82, 0.31],
      skyBand: 0.06,
      skyColumns: 12,
      skyFade: [
        [0, 0],
        [0.55, 1],
        [0.75, 1],
        [1, 0],
      ],
      floorBand: 0.86,
      feather: [
        [0, 0],
        [0.1, 1],
        [0.86, 1],
        [1, 0],
      ],
      keep: [[0.625, 0.69]],
      stops: [0.37, 0.52, 0.72],
      lights: [0.68, 0.92],
      blendLights: true,
      skyline: 0.36,
    },
    plates: levantPlates,
  },
};

const svg = (body: string, width = W, height = H) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`,
  );

/** A vertical alpha ramp for `dest-in`: opaque between `from` and `to` (fractions), fading over `fade`. */
const ramp = (height: number, stops: [number, number][]) =>
  svg(
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops
      .map(([o, a]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${a}"/>`)
      .join('')}</linearGradient></defs><rect width="${W}" height="${height}" fill="url(#g)"/>`,
    W,
    height,
  );

/** The panel's feather, kept opaque to its top edge over the `keep` columns (px across the plate). */
function featherMask(height: number, stops: [number, number][], keep?: [number, number][]) {
  if (!keep) return ramp(height, stops);
  const opaqueFrom = (stops.find(([, a]) => a === 1)?.[0] ?? 0) * height;
  return svg(
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops
      .map(([o, a]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${a}"/>`)
      .join('')}</linearGradient>
    <linearGradient id="k" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.3" stop-color="#fff" stop-opacity="1"/><stop offset="0.7" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect width="${W}" height="${height}" fill="url(#g)"/>
    ${keep.map(([x0, x1]) => `<rect x="${x0}" y="0" width="${x1 - x0}" height="${opaqueFrom}" fill="url(#k)"/>`).join('')}`,
    W,
    height,
  );
}

async function averageColour(image: Sharp): Promise<[number, number, number]> {
  const { channels } = await image.clone().stats();
  return [channels[0]!.mean, channels[1]!.mean, channels[2]!.mean].map(Math.round) as [
    number,
    number,
    number,
  ];
}

/** The commonest colour, roughly: a sky's own, not pulled toward a tree or a sun at its edge. */
async function medianColour(image: Sharp): Promise<[number, number, number]> {
  const { data, info } = await image
    .clone()
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return [0, 1, 2].map((c) => {
    const values: number[] = [];
    for (let i = c; i < data.length; i += info.channels) values.push(data[i]!);
    values.sort((a, b) => a - b);
    return values[values.length >> 1]!;
  }) as [number, number, number];
}

const hex = ([r, g, b]: number[]) =>
  `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v!)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i]! - v) * t);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Three passes of a box blur on an RGB float image: close to a Gaussian. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  let a = src;
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (let k = -r; k <= r; k++)
            s += a[(y * w + Math.min(w - 1, Math.max(0, x + k))) * 3 + c]!;
          b[(y * w + x) * 3 + c] = s / (2 * r + 1);
        }
    const v = new Float32Array(a.length);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (let k = -r; k <= r; k++)
            s += b[(Math.min(h - 1, Math.max(0, y + k)) * w + x) * 3 + c]!;
          v[(y * w + x) * 3 + c] = s / (2 * r + 1);
        }
    a = v;
  }
  return a;
}

/**
 * The panel without its painted badge. Its disc (with the rim's glow) takes
 * the sky's tone from the pixels around it, carried smoothly inward (a
 * Laplace fill, so no edge shows), plus the fine detail of a patch of clean
 * sky: clouds, rain, flakes or stars, so the fill is not a flat blot.
 */
async function withoutBadge(png: Buffer, badge: Badge): Promise<Buffer> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const outer = badge.r + 12;
  const inner = badge.r + 7;
  const x0 = Math.max(0, Math.floor(badge.x - outer) - 3);
  const x1 = Math.min(width - 1, Math.ceil(badge.x + outer) + 3);
  const y0 = Math.max(0, Math.floor(badge.y - outer) - 3);
  const y1 = Math.min(height - 1, Math.ceil(badge.y + outer) + 3);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const dist = (x: number, y: number) => Math.hypot(x - badge.x, y - badge.y);
  const px = (x: number, y: number, c: number) => data[(y * width + x) * channels + c]!;

  const tone = new Float32Array(bw * bh * 3);
  const hole = new Uint8Array(bw * bh);
  const ring = [0, 0, 0];
  let ringCount = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = (y - y0) * bw + (x - x0);
      for (let c = 0; c < 3; c++) tone[i * 3 + c] = px(x, y, c);
      const d = dist(x, y);
      if (d <= outer) hole[i] = 1;
      else if (d <= outer + 3) {
        for (let c = 0; c < 3; c++) ring[c]! += px(x, y, c);
        ringCount++;
      }
    }
  for (let i = 0; i < bw * bh; i++)
    if (hole[i]) for (let c = 0; c < 3; c++) tone[i * 3 + c] = ring[c]! / ringCount;
  // Successive over-relaxation: settles the disc to the smooth surface its rim dictates.
  for (let pass = 0; pass < 900; pass++)
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) {
        const i = y * bw + x;
        if (!hole[i]) continue;
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          let n = 0;
          for (const [ok, j] of [
            [x > 0, i - 1],
            [x < bw - 1, i + 1],
            [y > 0, i - bw],
            [y < bh - 1, i + bw],
          ] as const) {
            if (!ok) continue;
            sum += tone[j * 3 + c]!;
            n++;
          }
          tone[i * 3 + c]! += 1.9 * (sum / n - tone[i * 3 + c]!);
        }
      }

  // The patch of sky, stretched onto the badge's square (bilinear).
  const patch = new Float32Array(bw * bh * 3);
  const [sx0, sx1] = badge.sky.x;
  const [sy0, sy1] = badge.sky.y;
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const sx = sx0 + (x / (bw - 1)) * (sx1 - sx0);
      const sy = sy0 + (y / (bh - 1)) * (sy1 - sy0);
      const fx = Math.floor(sx);
      const fy = Math.floor(sy);
      const tx = sx - fx;
      const ty = sy - fy;
      const gx = Math.min(width - 1, fx + 1);
      const gy = Math.min(height - 1, fy + 1);
      for (let c = 0; c < 3; c++) {
        const top = px(fx, fy, c) * (1 - tx) + px(gx, fy, c) * tx;
        const bottom = px(fx, gy, c) * (1 - tx) + px(gx, gy, c) * tx;
        patch[(y * bw + x) * 3 + c] = top * (1 - ty) + bottom * ty;
      }
    }
  const smooth = boxBlur(patch, bw, bh, 5);

  const out = Buffer.from(data);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const a = clamp01((outer - dist(x, y)) / (outer - inner));
      if (a === 0) continue;
      const i = (y - y0) * bw + (x - x0);
      for (let c = 0; c < 3; c++) {
        const filled = tone[i * 3 + c]! + patch[i * 3 + c]! - smooth[i * 3 + c]!;
        const p = (y * width + x) * channels + c;
        out[p] = Math.max(0, Math.min(255, Math.round(data[p]! * (1 - a) + filled * a)));
      }
    }
  return sharp(out, { raw: { width, height, channels } }).png().toBuffer();
}

/**
 * Painted rain streaks and snowflakes taken out of the sky above the skyline
 * (a median filter), for plates of drier weather made from a wet panel. The
 * `keep` columns (minarets) are left as painted.
 */
async function calm(png: Buffer, layout: Layout): Promise<Buffer> {
  // Wide enough for the biggest painted flakes (about 6 px); the sky's gradients survive it.
  const { width, height } = await sharp(png).metadata();
  const alpha = Buffer.alloc(width * height);
  const fadeFrom = (layout.skyline - 0.05) * height;
  const fadeTo = layout.skyline * height;
  for (let y = 0; y < height; y++) {
    const v = clamp01((fadeTo - y) / (fadeTo - fadeFrom));
    for (let x = 0; x < width; x++) {
      let keep = 0;
      for (const [k0, k1] of layout.keep ?? []) {
        keep = Math.max(keep, clamp01(Math.min(x - k0 * width + 4, k1 * width + 4 - x) / 8));
      }
      alpha[y * width + x] = Math.round(255 * v * (1 - keep));
    }
  }
  // Joined by hand: in one pipeline, sharp drops a joined alpha when it removes the source's.
  const median = await sharp(png).median(9).removeAlpha().raw().toBuffer();
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = median[i * 3]!;
    rgba[i * 4 + 1] = median[i * 3 + 1]!;
    rgba[i * 4 + 2] = median[i * 3 + 2]!;
    rgba[i * 4 + 3] = alpha[i]!;
  }
  const quiet = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return sharp(png)
    .composite([{ input: quiet }])
    .removeAlpha()
    .png()
    .toBuffer();
}

/** A panel as the sheet has it, or cleaned: its badge taken out, its sky calmed. */
async function panelImage(city: City, mood: Mood, calmSky: boolean): Promise<Sharp> {
  const { rect, badge } = city.panels[mood]!;
  const source = sharp(join(SHEETS, city.sheet)).extract(rect);
  if (!badge && !calmSky) return source;
  let png: Buffer = await source.removeAlpha().png().toBuffer();
  if (badge) png = await withoutBadge(png, badge);
  if (calmSky) png = await calm(png, city.layout);
  const inset = city.inset ?? 0;
  return sharp(png).extract({
    left: inset,
    top: inset,
    width: rect.width - 2 * inset,
    height: rect.height - 2 * inset,
  });
}

/** A day plate from one panel. */
async function dayPlate(city: City, mood: Mood, calmSky: boolean): Promise<Plate> {
  const layout = city.layout;
  const { rect } = city.panels[mood]!;
  const inset = city.inset ?? 0;
  const stripW = Math.round((rect.width - 2 * inset) * layout.scale);
  const stripH = Math.round((rect.height - 2 * inset) * layout.scale);
  const cropLeft = Math.round(layout.alignX[0] * stripW - layout.alignX[1] * W);
  const top = Math.round(layout.alignY[1] * H - layout.alignY[0] * stripH);
  if (cropLeft < 0 || cropLeft + W > stripW || top < 0) {
    throw new Error(`${mood}: the panel does not cover the plate's width from its place`);
  }
  const strip = await (
    await panelImage(city, mood, calmSky)
  )
    .removeAlpha()
    .resize(stripW, stripH, { kernel: 'lanczos3' })
    .extract({ left: cropLeft, top: 0, width: W, height: stripH })
    .png()
    .toBuffer();

  const skyBand = sharp(strip).extract({
    left: 0,
    top: 0,
    width: W,
    height: Math.round(stripH * layout.skyBand),
  });
  const waterBand = sharp(strip).extract({
    left: 0,
    top: Math.round(stripH * layout.floorBand),
    width: W,
    height: stripH - Math.round(stripH * layout.floorBand),
  });
  // Averaged across a narrow band (skyColumns), a tower or a tree weighs too much: the median, then.
  const skyTop = await (layout.skyColumns ? medianColour : averageColour)(
    skyBand.clone().extract({ left: 0, top: 0, width: W, height: 12 }),
  );
  const water = await averageColour(waterBand);
  // The haze: the water's colour, lighter, a little lighter still in the middle where the cards are.
  const haze = mix(water, [255, 255, 255], 0.42);
  const hazeMid = mix(water, [255, 255, 255], 0.55);
  const [waterAt, hazeAt, hazeMidAt] = layout.stops;
  const base = svg(
    `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(mix(skyTop, [255, 255, 255], 0.12))}"/>
      <stop offset="0.12" stop-color="${hex(skyTop)}"/>
      <stop offset="${waterAt}" stop-color="${hex(water)}"/>
      <stop offset="${hazeAt}" stop-color="${hex(haze)}"/>
      <stop offset="${hazeMidAt}" stop-color="${hex(hazeMid)}"/>
      <stop offset="1" stop-color="${hex(haze)}"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#b)"/>`,
  );

  const skyH = top + 140;
  // Blurred taller and wider than needed, then cut: the blur's own edges never show.
  const skySource = layout.skyColumns
    ? sharp(
        await skyBand
          .clone()
          .resize(layout.skyColumns, Math.round(stripH * layout.skyBand), { fit: 'fill' })
          .png()
          .toBuffer(),
      )
    : skyBand;
  const skyBlurred = await skySource
    .resize(W + 120, skyH + 120, {
      fit: 'fill',
      kernel: layout.skyColumns ? 'mitchell' : 'lanczos3',
    })
    .blur(26)
    .extract({ left: 60, top: 60, width: W, height: skyH })
    .png()
    .toBuffer();
  const sky = await sharp(skyBlurred)
    .composite([
      {
        input: ramp(
          skyH,
          layout.skyFade ?? [
            [0, 1],
            [0.7, 1],
            [1, 0],
          ],
        ),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
  const waterH = 560;
  const waterTop = top + stripH - 90;
  const waterBlurred = await waterBand
    .resize(W + 120, waterH, { fit: 'fill' })
    .blur(20)
    .extract({ left: 60, top: 0, width: W, height: waterH })
    .png()
    .toBuffer();
  const waterBlur = await sharp(waterBlurred)
    .composite([
      {
        input: ramp(waterH, [
          [0, 0],
          [0.12, 1],
          [0.45, 0.8],
          [1, 0],
        ]),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
  const keep = layout.keep?.map(
    ([k0, k1]) => [k0 * stripW - cropLeft, k1 * stripW - cropLeft] as [number, number],
  );
  const feathered = await sharp(strip)
    .composite([{ input: featherMask(stripH, layout.feather, keep), blend: 'dest-in' }])
    .png()
    .toBuffer();

  const png = await sharp(base)
    .composite([
      { input: sky, top: 0, left: 0 },
      { input: waterBlur, top: waterTop, left: 0 },
      { input: feathered, top, left: 0 },
    ])
    .png()
    .toBuffer();
  return { png, top, height: stripH };
}

/** A pseudo-random sequence, so the stars stay put between runs. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Night from a day plate: darker, bluer, the windows lit; stars when the sky is clear. */
async function nightPlate(day: Plate, stars: boolean, layout: Layout): Promise<Plate> {
  const { top, height } = day;
  const rand = seeded(42);
  const starDots = stars
    ? Array.from({ length: 140 }, () => {
        const x = rand() * W;
        const y = rand() * (top + height * 0.35);
        const r = 0.8 + rand() * 2.2;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fffbe8" opacity="${(0.45 + rand() * 0.55).toFixed(2)}"/>`;
      }).join('') +
      `<circle cx="${W * 0.82}" cy="${top * 0.55}" r="46" fill="#fff6d8"/><circle cx="${W * 0.82}" cy="${top * 0.55}" r="110" fill="#fff6d8" opacity="0.12"/>`
    : '';
  const city = top + height * layout.lights[0];
  const water = top + height * layout.lights[1];
  const sky = svg(
    `<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1747" stop-opacity="0.6"/><stop offset="0.3" stop-color="#152a6e" stop-opacity="0.35"/><stop offset="1" stop-color="#1b2c66" stop-opacity="0.5"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#n)"/>${starDots}`,
  );
  // Lamp light brightens the city and its reflection (screen), rather than covering them.
  const lamps = svg(
    `<defs><radialGradient id="w" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#b8742a"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="#000"/>
    <ellipse cx="${W / 2}" cy="${city}" rx="${W * 0.75}" ry="${height * 0.2}" fill="url(#w)"/>
    <ellipse cx="${W / 2}" cy="${water}" rx="${W * 0.65}" ry="${height * 0.28}" fill="url(#w)" opacity="0.7"${layout.blendLights ? ' style="mix-blend-mode:screen"' : ''}/>`,
  );
  const png = await sharp(
    await sharp(day.png)
      .modulate({ brightness: 0.5, saturation: 0.85 })
      .composite([{ input: lamps, blend: 'screen' }])
      .png()
      .toBuffer(),
  )
    .composite([{ input: sky }])
    .png()
    .toBuffer();
  return { ...day, png };
}

async function graded(
  day: Plate,
  modulate: Parameters<Sharp['modulate']>[0],
  overlay?: string,
): Promise<Plate> {
  const image = sharp(day.png).modulate(modulate);
  const png = await (
    overlay
      ? image.composite([{ input: svg(`<rect width="${W}" height="${H}" fill="${overlay}"/>`) }])
      : image
  )
    .png()
    .toBuffer();
  return { ...day, png };
}

/** Autumn from a summer plate: the greens of trees and hillsides turned gold and orange, the light warmer. */
async function autumnal(day: Plate): Promise<Plate> {
  const { data, info } = await sharp(day.png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i]! / 255;
    const g = data[i + 1]! / 255;
    const b = data[i + 2]! / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d === 0) continue;
    const s = d / max;
    let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    // Greens and the warm olive of sunlit leaves (62–150°) turn fully, the edges of
    // the band partly; sandstone (below 50°), greys and the sky stay.
    const band = clamp01(Math.min((h - 50) / 12, (170 - h) / 20));
    const w = band * clamp01((s - 0.12) / 0.15);
    if (w === 0) continue;
    // Olive and yellow-greens become gold, deep greens orange.
    const target = 40 - 20 * clamp01((h - 62) / 80);
    const h2 = (h + (target - h) * w + 360) % 360;
    const s2 = Math.min(1, s * (1 + 0.2 * w));
    const c = max * s2;
    const x = c * (1 - Math.abs(((h2 / 60) % 2) - 1));
    const m = max - c;
    const [r2, g2, b2] =
      h2 < 60 ? [c, x, 0] : h2 < 120 ? [x, c, 0] : h2 < 180 ? [0, c, x] : [0, x, c];
    data[i] = Math.round((r2 + m) * 255);
    data[i + 1] = Math.round((g2 + m) * 255);
    data[i + 2] = Math.round((b2 + m) * 255);
  }
  // And the low, warm light of an autumn afternoon: leaves painted gold already still read as autumn.
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
    .composite([{ input: svg(`<rect width="${W}" height="${H}" fill="rgba(255,140,50,0.1)"/>`) }])
    .png()
    .toBuffer();
  return { ...day, png };
}

/** Fog from a calmed rain plate: lighter, greyer and softer under a mist that thickens over the town. */
async function foggy(day: Plate, layout: Layout): Promise<Plate> {
  const at = (y: number) => (y / H).toFixed(3);
  const town = day.top + day.height * layout.lights[0];
  const mist = svg(
    `<defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#eef1f4" stop-opacity="0.3"/>
      <stop offset="${at(day.top + day.height * 0.3)}" stop-color="#eef1f4" stop-opacity="0.42"/>
      <stop offset="${at(town)}" stop-color="#eef1f4" stop-opacity="0.62"/>
      <stop offset="${at(day.top + day.height)}" stop-color="#eef1f4" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#eef1f4" stop-opacity="0.3"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#m)"/>`,
  );
  const png = await sharp(day.png)
    .modulate({ brightness: 1.25, saturation: 0.5 })
    .blur(2)
    .composite([{ input: mist }])
    .png()
    .toBuffer();
  return { ...day, png };
}

async function build(name: string, city: City) {
  await mkdir(city.out, { recursive: true });
  const days = new Map<string, Promise<Plate>>();
  const painter: Painter = {
    day: (mood, calmSky = false) => {
      const key = `${mood}:${calmSky}`;
      if (!days.has(key)) days.set(key, dayPlate(city, mood, calmSky));
      return days.get(key)!;
    },
    night: async (day, stars) => nightPlate(await day, stars, city.layout),
    graded: async (day, modulate, overlay) => graded(await day, modulate, overlay),
    autumnal: async (day) => autumnal(await day),
    foggy: async (day) => foggy(await day, city.layout),
  };
  const plates = city.plates(painter);

  for (const plate of scenePlates) {
    const { png } = await plates[plate]();
    await sharp(png)
      .webp({ quality: 72 })
      .toFile(join(city.out, `${plate}.webp`));
    if (city.small) {
      await sharp(png)
        .resize({ width: 780 })
        .webp({ quality: 70 })
        .toFile(join(city.out, `${plate}-780.webp`));
    }
    const { size } = await stat(join(city.out, `${plate}.webp`));
    console.log(`${name} ${plate}: ${Math.round(size / 1024)} kB`);
  }
}

const asked = process.argv.slice(2);
for (const name of asked.length ? asked : Object.keys(cities)) {
  const city = cities[name];
  if (!city) throw new Error(`No sheet for "${name}": ${Object.keys(cities).join(', ')}`);
  await build(name, city);
}
