/**
 * Temporary weather plates (docs/plans/weather-scenes.md#55-until-organizers-paint-them):
 * the twelve plates of a scene set, cut from the six strips of
 * `design/Stockholm Waterfront Through Six Seasons.png` until organizers
 * upload painted ones. Each strip becomes a tall 1290 × 2796 plate: the
 * skyline across the upper third with its waterline at 27 % of the height,
 * the sky stretched upward and the water and a soft haze downward in the
 * strip's own colours. Night plates are darkened day plates with lit
 * windows and, when clear, code-drawn stars. Soft on phones (the strips are
 * 238 px high), but enough to build and review the scene.
 *
 * Writes `public/weather/temporary/<plate>.webp` (1290 px wide) and
 * `<plate>-780.webp`. Run: npm run weather:plates -w @trip-organizer/web
 */
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp, { type Sharp } from 'sharp';
import { scenePlates, type ScenePlate } from '@trip-organizer/shared';

const here = dirname(fileURLToPath(import.meta.url));
const SOURCE = join(here, '../../../design/Stockholm Waterfront Through Six Seasons.png');
const OUT = join(here, '../public/weather/temporary');

const W = 1290;
const H = 2796;
/** The strips of the source: 2 columns × 3 rows, between white gutters. */
const STRIP = { width: 1081, height: 238, xs: [0, 1088], ys: [0, 243, 487] };
type Strip = 'summer' | 'rain' | 'snow' | 'storm' | 'fog' | 'autumn';
const strips: Record<Strip, { col: number; row: number }> = {
  summer: { col: 0, row: 0 },
  rain: { col: 1, row: 0 },
  snow: { col: 0, row: 1 },
  storm: { col: 1, row: 1 },
  fog: { col: 0, row: 2 },
  autumn: { col: 1, row: 2 },
};

/** Scale of the strip in the plate; the tower (63 % across the strip) lands at two thirds of the width. */
const SCALE = 2.4;
const STRIP_W = Math.round(STRIP.width * SCALE);
const STRIP_H = Math.round(STRIP.height * SCALE);
const CROP_LEFT = Math.round(0.63 * STRIP_W - (2 / 3) * W);
/** The strip's waterline (82 % down) at 27 % of the plate. */
const STRIP_TOP = Math.round(0.27 * H - 0.82 * STRIP_H);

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

async function averageColour(image: Sharp): Promise<[number, number, number]> {
  const { channels } = await image.clone().stats();
  return [channels[0]!.mean, channels[1]!.mean, channels[2]!.mean].map(Math.round) as [
    number,
    number,
    number,
  ];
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

/** A day plate from one strip. */
async function dayPlate(name: Strip): Promise<Buffer> {
  const { col, row } = strips[name];
  const strip = await sharp(SOURCE)
    .extract({
      left: STRIP.xs[col]!,
      top: STRIP.ys[row]!,
      width: STRIP.width,
      height: STRIP.height,
    })
    .removeAlpha()
    .resize(STRIP_W, STRIP_H, { kernel: 'lanczos3' })
    .extract({ left: CROP_LEFT, top: 0, width: W, height: STRIP_H })
    .png()
    .toBuffer();

  const skyBand = sharp(strip).extract({
    left: 0,
    top: 0,
    width: W,
    height: Math.round(STRIP_H * 0.16),
  });
  const waterBand = sharp(strip).extract({
    left: 0,
    top: Math.round(STRIP_H * 0.86),
    width: W,
    height: STRIP_H - Math.round(STRIP_H * 0.86),
  });
  const skyTop = await averageColour(
    skyBand.clone().extract({ left: 0, top: 0, width: W, height: 12 }),
  );
  const water = await averageColour(waterBand);
  // The haze: the water's colour, lighter, a little lighter still in the middle where the cards are.
  const haze = mix(water, [255, 255, 255], 0.42);
  const hazeMid = mix(water, [255, 255, 255], 0.55);
  const base = svg(
    `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(mix(skyTop, [255, 255, 255], 0.12))}"/>
      <stop offset="0.12" stop-color="${hex(skyTop)}"/>
      <stop offset="0.3" stop-color="${hex(water)}"/>
      <stop offset="0.5" stop-color="${hex(haze)}"/>
      <stop offset="0.7" stop-color="${hex(hazeMid)}"/>
      <stop offset="1" stop-color="${hex(haze)}"/>
    </linearGradient></defs><rect width="${W}" height="${H}" fill="url(#b)"/>`,
  );

  const skyH = STRIP_TOP + 140;
  // Blurred taller and wider than needed, then cut: the blur's own edges never show.
  const skyBlurred = await skyBand
    .resize(W + 120, skyH + 120, { fit: 'fill' })
    .blur(26)
    .extract({ left: 60, top: 60, width: W, height: skyH })
    .png()
    .toBuffer();
  const sky = await sharp(skyBlurred)
    .composite([
      {
        input: ramp(skyH, [
          [0, 1],
          [0.7, 1],
          [1, 0],
        ]),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();
  const waterH = 560;
  const waterTop = STRIP_TOP + STRIP_H - 90;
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
  const feathered = await sharp(strip)
    .composite([
      {
        input: ramp(STRIP_H, [
          [0, 0],
          [0.16, 1],
          [0.86, 1],
          [1, 0],
        ]),
        blend: 'dest-in',
      },
    ])
    .png()
    .toBuffer();

  return sharp(base)
    .composite([
      { input: sky, top: 0, left: 0 },
      { input: waterBlur, top: waterTop, left: 0 },
      { input: feathered, top: STRIP_TOP, left: 0 },
    ])
    .png()
    .toBuffer();
}

/** A pseudo-random sequence, so the stars stay put between runs. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Night from a day plate: darker, bluer, the windows lit; stars when the sky is clear. */
async function nightPlate(day: Buffer, stars: boolean): Promise<Buffer> {
  const rand = seeded(42);
  const starDots = stars
    ? Array.from({ length: 140 }, () => {
        const x = rand() * W;
        const y = rand() * (STRIP_TOP + STRIP_H * 0.35);
        const r = 0.8 + rand() * 2.2;
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fffbe8" opacity="${(0.45 + rand() * 0.55).toFixed(2)}"/>`;
      }).join('') +
      `<circle cx="${W * 0.82}" cy="${STRIP_TOP * 0.55}" r="46" fill="#fff6d8"/><circle cx="${W * 0.82}" cy="${STRIP_TOP * 0.55}" r="110" fill="#fff6d8" opacity="0.12"/>`
    : '';
  const city = STRIP_TOP + STRIP_H * 0.62;
  const water = STRIP_TOP + STRIP_H * 0.95;
  const sky = svg(
    `<defs><linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1747" stop-opacity="0.6"/><stop offset="0.3" stop-color="#152a6e" stop-opacity="0.35"/><stop offset="1" stop-color="#1b2c66" stop-opacity="0.5"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#n)"/>${starDots}`,
  );
  // Lamp light brightens the city and its reflection (screen), rather than covering them.
  const lamps = svg(
    `<defs><radialGradient id="w" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#b8742a"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
    <rect width="${W}" height="${H}" fill="#000"/>
    <ellipse cx="${W / 2}" cy="${city}" rx="${W * 0.75}" ry="${STRIP_H * 0.2}" fill="url(#w)"/>
    <ellipse cx="${W / 2}" cy="${water}" rx="${W * 0.65}" ry="${STRIP_H * 0.28}" fill="url(#w)" opacity="0.7"/>`,
  );
  return sharp(
    await sharp(day)
      .modulate({ brightness: 0.5, saturation: 0.85 })
      .composite([{ input: lamps, blend: 'screen' }])
      .png()
      .toBuffer(),
  )
    .composite([{ input: sky }])
    .png()
    .toBuffer();
}

async function graded(
  day: Buffer,
  modulate: Parameters<Sharp['modulate']>[0],
  overlay?: string,
): Promise<Buffer> {
  const image = sharp(day).modulate(modulate);
  return (
    overlay
      ? image.composite([{ input: svg(`<rect width="${W}" height="${H}" fill="${overlay}"/>`) }])
      : image
  )
    .png()
    .toBuffer();
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const days = Object.fromEntries(
    await Promise.all(
      (Object.keys(strips) as Strip[]).map(async (s) => [s, await dayPlate(s)] as const),
    ),
  ) as Record<Strip, Buffer>;

  const plates: Record<ScenePlate, () => Promise<Buffer>> = {
    'bright-day-spring': () =>
      graded(days.summer, { brightness: 1.04, saturation: 0.95 }, 'rgba(255,190,215,0.16)'),
    'clear-day-summer': async () => days.summer,
    'bright-day-autumn': async () => days.autumn,
    'clear-day-winter': () =>
      graded(days.snow, { brightness: 1.03, saturation: 1.2 }, 'rgba(150,200,255,0.08)'),
    'overcast-day-green': () =>
      graded(days.rain, { brightness: 1.4, saturation: 0.45 }, 'rgba(235,238,244,0.18)'),
    'rain-day-green': async () => days.rain,
    'snow-day-winter': async () => days.snow,
    'fog-day': async () => days.fog,
    'storm-day': async () => days.storm,
    'clear-night-green': () => nightPlate(days.summer, true),
    'cloudy-night': () => nightPlate(days.rain, false),
    'snow-night-winter': () => nightPlate(days.snow, false),
  };

  for (const plate of scenePlates) {
    const png = await plates[plate]();
    await sharp(png)
      .webp({ quality: 72 })
      .toFile(join(OUT, `${plate}.webp`));
    await sharp(png)
      .resize({ width: 780 })
      .webp({ quality: 70 })
      .toFile(join(OUT, `${plate}-780.webp`));
    const { size } = await stat(join(OUT, `${plate}.webp`));
    console.log(`${plate}: ${Math.round(size / 1024)} kB`);
  }
}

await main();
