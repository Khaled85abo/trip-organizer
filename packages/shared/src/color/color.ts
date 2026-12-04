/**
 * Small, dependency-free colour maths: hex parsing, alpha compositing, WCAG
 * contrast, and OKLCH conversions.
 *
 * OKLCH is used wherever a colour has to change while keeping its identity:
 * safety tokens keep their hue and only move in lightness, and (from Phase 3)
 * the accent picked from a cover photo is corrected the same way.
 */

export interface Rgba {
  /** 0–1, gamma-encoded sRGB */
  r: number;
  g: number;
  b: number;
  /** 0–1 */
  a: number;
}

export interface Oklch {
  /** Perceptual lightness, 0–1 */
  l: number;
  /** Chroma, 0 to about 0.37 */
  c: number;
  /** Hue in degrees, 0–360 */
  h: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Parses `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`. Theme tokens use only these forms. */
export function parseHex(hex: string): Rgba {
  const match = HEX.exec(hex.trim());
  if (!match) throw new Error(`Not a hex colour: ${hex}`);
  let body = match[1]!;
  if (body.length <= 4) body = [...body].map((ch) => ch + ch).join('');
  const n = (i: number) => parseInt(body.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: body.length === 8 ? n(6) : 1 };
}

export function isHexColor(value: string): boolean {
  return HEX.test(value.trim());
}

export function toHex({ r, g, b, a }: Rgba): string {
  const byte = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}${a < 1 ? byte(a) : ''}`.toUpperCase();
}

/** Composites a possibly translucent colour over an opaque backdrop (source-over). */
export function composite(top: Rgba, backdrop: Rgba): Rgba {
  const a = top.a;
  return {
    r: top.r * a + backdrop.r * (1 - a),
    g: top.g * a + backdrop.g * (1 - a),
    b: top.b * a + backdrop.b * (1 - a),
    a: 1,
  };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG 2.x relative luminance of an opaque colour. */
export function relativeLuminance({ r, g, b }: Rgba): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.x contrast ratio between two colours. Translucent colours are first
 * composited: `fg` over `bg`, and `bg` over `backdrop` (white if not given).
 */
export function contrastRatio(
  fg: string | Rgba,
  bg: string | Rgba,
  backdrop?: string | Rgba,
): number {
  const base = backdrop ? asRgba(backdrop) : { r: 1, g: 1, b: 1, a: 1 };
  const background = composite(asRgba(bg), composite(base, { r: 1, g: 1, b: 1, a: 1 }));
  const foreground = composite(asRgba(fg), background);
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function asRgba(c: string | Rgba): Rgba {
  return typeof c === 'string' ? parseHex(c) : c;
}

export function rgbToOklch({ r, g, b }: Rgba): Oklch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(A * A + B * B);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

/** Converts OKLCH to sRGB without clamping; channels may fall outside 0–1. */
function oklchToRgbUnclamped({ l: L, c, h }: Oklch): Rgba {
  const hr = (h * Math.PI) / 180;
  const A = c * Math.cos(hr);
  const B = c * Math.sin(hr);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return {
    r: toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: 1,
  };
}

const EPS = 1e-4;
const inGamut = ({ r, g, b }: Rgba) =>
  r >= -EPS && r <= 1 + EPS && g >= -EPS && g <= 1 + EPS && b >= -EPS && b <= 1 + EPS;

/**
 * Converts OKLCH to sRGB. Out-of-gamut colours keep their lightness and hue
 * and lose chroma until they fit (binary search), which is how CSS Color 4
 * recommends mapping.
 */
export function oklchToRgb(color: Oklch): Rgba {
  let rgb = oklchToRgbUnclamped(color);
  if (inGamut(rgb)) return clampRgb(rgb);
  let lo = 0;
  let hi = color.c;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToRgbUnclamped({ ...color, c: mid });
    if (inGamut(candidate)) {
      lo = mid;
      rgb = candidate;
    } else {
      hi = mid;
    }
  }
  return clampRgb(oklchToRgbUnclamped({ ...color, c: lo }));
}

function clampRgb({ r, g, b, a }: Rgba): Rgba {
  const c = (v: number) => Math.min(1, Math.max(0, v));
  return { r: c(r), g: c(g), b: c(b), a };
}

export function oklchToHex(color: Oklch): string {
  return toHex(oklchToRgb(color));
}

export function hexToOklch(hex: string): Oklch {
  return rgbToOklch(parseHex(hex));
}

/**
 * Moves a colour's OKLCH lightness, keeping its hue, until it reaches
 * `minRatio` against `against`. Goes darker or lighter, whichever direction
 * gives more contrast against the backdrop. Returns the closest colour to the
 * original that passes, or the extreme if none does.
 */
export function adjustLightnessForContrast(
  hex: string,
  against: string,
  minRatio: number,
  options: { backdrop?: string; direction?: 'darker' | 'lighter' } = {},
): string {
  if (contrastRatio(hex, against, options.backdrop) >= minRatio)
    return toHex({ ...parseHex(hex), a: 1 });
  const start = hexToOklch(hex);
  const bgL = hexToOklch(
    toHex(composite(parseHex(against), parseHex(options.backdrop ?? '#FFFFFF'))),
  ).l;
  const direction = options.direction ?? (bgL > 0.5 ? 'darker' : 'lighter');
  const target = direction === 'darker' ? 0 : 1;
  let lo = start.l;
  let hi = target;
  let best = oklchToHex({ ...start, l: target });
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToHex({ ...start, l: mid });
    if (contrastRatio(candidate, against, options.backdrop) >= minRatio) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

/** Smallest angular distance between two hues, in degrees. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
