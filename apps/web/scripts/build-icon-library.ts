/**
 * Cuts the feature icon library out of the visual direction guide
 * (design/travel_app_visual_direction_and_icon_design_guide.pdf). Run with
 *
 *   npm run icons:library -w @trip-organizer/web [-- --preview <file.png>] [--only a,b]
 *
 * after the guide's catalogue changes; the WebP files are committed in
 * public/app-icons. `--preview` also writes a review sheet of every icon on
 * the light and dark page colours; `--only` writes just the icons named.
 *
 * The app's own additions (a `source` in the catalogue instead of a `cell`)
 * are single objects on a white page in design/icons: the page is flooded
 * away from the edges (white parts inside the object stay), the object is set
 * on a frosted medallion drawn like the guide's, and written the same way.
 *
 * The guide embeds its catalogue as one 1536 × 1024 image (page 1): 32 icons,
 * each on a frosted medallion of the same size, on a near-white page with a
 * label under each. For every icon in components/icons/catalog.ts this
 *
 * 1. finds the medallion's centre (the centroid of everything that is not
 *    page, less the contact shadow's pull downwards);
 * 2. keeps the medallion as a solid disc with a crisp edge, so white details
 *    (a plate, a cloud, a calendar page) stay solid on dark backgrounds;
 * 3. outside it, keeps only what pokes out (the bus's nose, the bell's rays):
 *    the difference from the page becomes transparency and the page colour is
 *    un-mixed, so those parts keep their own colour on any background. The
 *    medallion's soft glow is left behind: AppIcon draws its halo in CSS,
 *    where each state can change it;
 * 4. cuts the label away and drops specks not attached to the icon;
 * 5. writes `<name>.webp` (192 px) and `<name>-96.webp`, the medallion
 *    centred and filling APP_ICON_MEDALLION_SHARE of the square.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { brandPalette } from '@trip-organizer/shared';
import { appIcons, APP_ICON_MEDALLION_SHARE } from '@/components/icons/catalog';

const here = dirname(fileURLToPath(import.meta.url));
const guide = resolve(
  here,
  '../../../design/travel_app_visual_direction_and_icon_design_guide.pdf',
);
const out = resolve(here, '../public/app-icons');
const root = resolve(here, '../../..');

/** The catalogue's layout: column and row centres (first guesses), medallion radius. */
const COLUMNS = [118, 308, 498, 684, 872, 1058, 1244, 1430];
const ROWS = [190, 405, 610, 828];
const RADIUS = 74;
/** The 3D objects and their contact shadows pull the centroid this far down. */
const SHADOW_PULL = 7;
/** Half the tile: room for what pokes out of the medallion. */
const HALF = Math.round(RADIUS / APP_ICON_MEDALLION_SHARE); // 98
/**
 * Outside the medallion: below this difference from the page is glow, not
 * object; and pale, unsaturated pixels are rim light, also not object.
 */
const GLOW = 12;
const objectness = ([r, g, b]: readonly number[]) => {
  const saturation = Math.max(r!, g!, b!) - Math.min(r!, g!, b!);
  const lightness = 0.299 * r! + 0.587 * g! + 0.114 * b!;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return Math.max(clamp((saturation - 12) / 20), clamp((215 - lightness) / 30));
};

interface Rgb {
  data: Buffer;
  width: number;
  height: number;
}

/** The first image XObject of the PDF, decoded to raw RGB (ASCII85 and Flate filters). */
function catalogueImage(pdf: Buffer): Rgb {
  const text = pdf.toString('latin1');
  const at = text.indexOf('/Subtype /Image');
  if (at < 0) throw new Error('No image in the guide.');
  const dictStart = text.lastIndexOf('<<', at);
  const streamAt = text.indexOf('stream', at);
  const dict = text.slice(dictStart, streamAt);
  const width = Number(/\/Width (\d+)/.exec(dict)?.[1]);
  const height = Number(/\/Height (\d+)/.exec(dict)?.[1]);
  const filters = [...(/\/Filter\s*\[?([^\]>]*)/.exec(dict)?.[1] ?? '').matchAll(/\/(\w+)/g)].map(
    (m) => m[1],
  );
  let start = streamAt + 'stream'.length;
  if (text[start] === '\r') start++;
  if (text[start] === '\n') start++;
  let data: Buffer = pdf.subarray(start, text.indexOf('endstream', start));
  for (const filter of filters) {
    if (filter === 'ASCII85Decode') data = ascii85(data.toString('latin1'));
    else if (filter === 'FlateDecode') data = inflateSync(data);
    else throw new Error(`Unsupported PDF filter ${filter}`);
  }
  if (data.length !== width * height * 3) throw new Error('The catalogue is not 8-bit RGB.');
  return { data, width, height };
}

function ascii85(input: string): Buffer {
  let text = input.replace(/\s+/g, '');
  if (text.startsWith('<~')) text = text.slice(2);
  const end = text.indexOf('~>');
  if (end >= 0) text = text.slice(0, end);
  const bytes: number[] = [];
  let group: number[] = [];
  const flush = (count: number) => {
    let value = 0;
    for (const digit of group) value = value * 85 + digit;
    const word = [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
    bytes.push(...word.slice(0, count));
    group = [];
  };
  for (const char of text) {
    if (char === 'z' && group.length === 0) {
      bytes.push(0, 0, 0, 0);
      continue;
    }
    group.push(char.charCodeAt(0) - 33);
    if (group.length === 5) flush(4);
  }
  if (group.length) {
    const count = group.length - 1;
    while (group.length < 5) group.push(84);
    flush(count);
  }
  return Buffer.from(bytes);
}

function cutIcon(img: Rgb, [row, column]: readonly [number, number]): Buffer {
  const { data, width } = img;
  const px = (x: number, y: number) => {
    const i = (Math.round(y) * width + Math.round(x)) * 3;
    return [data[i]!, data[i + 1]!, data[i + 2]!] as const;
  };
  const diff = (p: readonly number[], q: readonly number[]) =>
    Math.max(Math.abs(p[0]! - q[0]!), Math.abs(p[1]! - q[1]!), Math.abs(p[2]! - q[2]!));
  /** The page colour around a point: the median of a ring above it, clear of labels. */
  const pageAround = (cx: number, cy: number) => {
    const samples: (readonly number[])[] = [];
    for (let a = 200; a <= 340; a += 4)
      for (const r of [102, 106]) {
        const t = (a * Math.PI) / 180;
        samples.push(px(cx + r * Math.cos(t), cy + r * Math.sin(t)));
      }
    const median = (k: number) =>
      samples.map((s) => s[k]!).sort((a, b) => a - b)[samples.length >> 1]!;
    return [median(0), median(1), median(2)] as const;
  };

  // 1. The medallion's centre.
  let cx = COLUMNS[column]!;
  let cy = ROWS[row]!;
  let page = pageAround(cx, cy);
  for (let i = 0; i < 12; i++) {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let y = Math.round(cy - 92); y <= Math.round(cy + 80); y++)
      for (let x = Math.round(cx - 92); x <= Math.round(cx + 92); x++) {
        if (Math.hypot(x - cx, y - cy) > 92 || diff(px(x, y), page) <= 5) continue;
        sx += x;
        sy += y;
        n++;
      }
    cx = sx / n;
    cy = sy / n;
    page = pageAround(cx, cy);
  }
  cx = Math.round(cx);
  cy = Math.round(cy - SHADOW_PULL);

  // The label: the first row below the medallion with dark text in it.
  let labelTop = cy + HALF;
  for (let y = cy + 70; y < cy + HALF; y++) {
    let dark = 0;
    for (let x = cx - 90; x <= cx + 90; x++) {
      const [r, g, b] = px(x, y);
      if (0.299 * r + 0.587 * g + 0.114 * b < 120) dark++;
    }
    if (dark >= 3) {
      labelTop = y - 3;
      break;
    }
  }

  // 2–3. Alpha and un-mixed colour.
  const size = HALF * 2;
  const rgba = Buffer.alloc(size * size * 4);
  const alpha = new Float32Array(size * size);
  for (let ty = 0; ty < size; ty++)
    for (let tx = 0; tx < size; tx++) {
      const dx = tx - HALF;
      const dy = ty - HALF;
      const x = cx + dx;
      const y = cy + dy;
      const colour = px(x, y);
      const d = Math.hypot(dx, dy);
      const disc = Math.min(1, Math.max(0, RADIUS + 0.5 - d));
      const matte =
        d <= RADIUS
          ? 0
          : Math.min(1, Math.max(0, (diff(colour, page) - GLOW) / 24)) * objectness(colour);
      let a = Math.max(disc, matte);
      if (y >= labelTop && d > RADIUS - 6) a = 0;
      a *= Math.min(1, Math.max(0, (HALF - Math.max(Math.abs(dx), Math.abs(dy))) / 3));
      if (a < 0.02) a = 0;
      const i = ty * size + tx;
      alpha[i] = a;
      for (let k = 0; k < 3; k++) {
        const value =
          disc >= matte || a === 0 ? colour[k]! : page[k]! + (colour[k]! - page[k]!) / a;
        rgba[i * 4 + k] = Math.round(Math.min(255, Math.max(0, value)));
      }
    }

  // 4. Only what is attached to the icon.
  const reached = new Uint8Array(size * size);
  const queue = [HALF * size + HALF];
  reached[queue[0]!] = 1;
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % size;
    const y = (i - x) / size;
    for (let oy = -1; oy <= 1; oy++)
      for (let ox = -1; ox <= 1; ox++) {
        const nx = x + ox;
        const ny = y + oy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const j = ny * size + nx;
        if (!reached[j] && alpha[j]! > 0.06) {
          reached[j] = 1;
          queue.push(j);
        }
      }
  }
  for (let i = 0; i < size * size; i++)
    rgba[i * 4 + 3] = reached[i] ? Math.round(alpha[i]! * 255) : 0;
  return rgba;
}

/**
 * The guide's medallion, drawn: a frosted disc lit from the top left, pale
 * blue at the rim, with the object's own colour glowing up from the bottom and
 * spilling a little past the edge, and a soft rim light, as the cut icons have.
 */
const medallion = (tint: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${HALF * 2}" height="${HALF * 2}">
  <defs>
    <radialGradient id="m" cx="40%" cy="30%" r="78%">
      <stop offset="0" stop-color="#f7faff"/>
      <stop offset="0.5" stop-color="#e2edfe"/>
      <stop offset="1" stop-color="#bcd0f8"/>
    </radialGradient>
    <clipPath id="disc"><circle cx="${HALF}" cy="${HALF}" r="${RADIUS}"/></clipPath>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
    <filter id="rim" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.2"/></filter>
  </defs>
  <ellipse cx="${HALF}" cy="${HALF + RADIUS - 6}" rx="${RADIUS - 14}" ry="12" fill="${tint}" opacity="0.28" filter="url(#soft)"/>
  <circle cx="${HALF}" cy="${HALF}" r="${RADIUS}" fill="url(#m)"/>
  <g clip-path="url(#disc)">
    <ellipse cx="${HALF}" cy="${HALF + 46}" rx="${RADIUS - 10}" ry="34" fill="${tint}" opacity="0.34" filter="url(#soft)"/>
    <circle cx="${HALF}" cy="${HALF}" r="${RADIUS - 1.5}" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.8" filter="url(#rim)"/>
  </g>
</svg>`);

/** A soft contact shadow under the object, in the medallion's deep blue. */
const contactShadow = (width: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width + 40}" height="40">
  <defs><filter id="s" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter></defs>
  <ellipse cx="${(width + 40) / 2}" cy="20" rx="${width * 0.38}" ry="6" fill="#1a3280" opacity="0.3" filter="url(#s)"/>
</svg>`);

/** Gloss across the object's top, as on the guide's objects: white fading out by half its height. */
const gloss = (width: number, height: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/>
    <stop offset="0.42" stop-color="#ffffff" stop-opacity="0.12"/>
    <stop offset="0.6" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient></defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
</svg>`);

/** Below this distance from white, a pixel joined to the edges is page, fading out towards white. */
const PAGE = 40;
/** The object's largest side on the medallion (of 148 px): about the guide's objects' size. */
const OBJECT = 128;

/**
 * An addition from design/icons, in the guide's style: the object cut from its
 * white page, its colours brought up to the guide's saturated, glossy look,
 * with a contact shadow, on a medallion glowing in its tint. Raw RGBA.
 */
async function standaloneIcon(file: string, tint: string): Promise<Buffer> {
  const { data, info } = await sharp(resolve(root, file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const away = (i: number) => 255 - Math.min(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
  const page = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (i: number) => {
    if (page[i] || away(i) >= PAGE) return;
    page[i] = 1;
    queue.push(i);
  };
  for (let x = 0; x < width; x++) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    visit(y * width);
    visit(y * width + width - 1);
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = page[i] ? Math.min(1, Math.max(0, (away(i) - 4) / (PAGE - 4))) : 1;
    for (let k = 0; k < 3; k++) {
      const c = data[i * 4 + k]!;
      // Un-mix the white from the soft edge, so it keeps its own colour on the medallion.
      rgba[i * 4 + k] = a > 0 ? Math.round(Math.min(255, Math.max(0, 255 + (c - 255) / a))) : 0;
    }
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  const cut = await sharp(rgba, { raw: { width, height, channels: 4 } })
    .trim({ threshold: 10 })
    .resize(OBJECT, OBJECT, { fit: 'inside', kernel: 'lanczos3' })
    // The guide's objects are saturated and crisp; the additions come softer and paler.
    .modulate({ saturation: VIVID.saturation, brightness: VIVID.brightness, hue: VIVID.hue })
    .linear(VIVID.contrast, -(VIVID.contrast - 1) * 128)
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = cut.info;
  const shine = await sharp(gloss(w, h))
    .composite([{ input: cut.data, blend: 'dest-in' }])
    .png()
    .toBuffer();
  const object = await sharp(cut.data)
    .composite([{ input: shine, blend: 'screen' }])
    .png()
    .toBuffer();
  const left = Math.round(HALF - w / 2);
  const top = Math.round(HALF - h / 2);
  return sharp(medallion(tint))
    .composite([
      { input: contactShadow(w), left: left - 20, top: Math.min(top + h - 20, HALF * 2 - 40) },
      { input: object, left, top },
    ])
    .ensureAlpha()
    .raw()
    .toBuffer();
}

/** How much the additions' colours are brought up to the guide's (hue: sky blue towards its royal blue). */
const VIVID = { saturation: 1.4, brightness: 0.97, contrast: 1.14, hue: 5 };

async function main() {
  const img = catalogueImage(readFileSync(guide));
  mkdirSync(out, { recursive: true });
  const size = HALF * 2;
  const onlyAt = process.argv.indexOf('--only');
  const only = onlyAt > 0 ? process.argv[onlyAt + 1]?.split(',') : undefined;
  const tiles: { name: string; png: Buffer }[] = [];
  for (const icon of appIcons) {
    if (only && !only.includes(icon.name)) continue;
    const raw =
      'cell' in icon
        ? cutIcon(img, icon.cell)
        : await standaloneIcon(icon.source, brandPalette[icon.tint].hex);
    const tile = sharp(raw, { raw: { width: size, height: size, channels: 4 } });
    for (const [suffix, px] of [
      ['', 192],
      ['-96', 96],
    ] as const) {
      const webp = await tile
        .clone()
        .resize(px, px, { kernel: 'lanczos3' })
        .webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true })
        .toBuffer();
      writeFileSync(resolve(out, `${icon.name}${suffix}.webp`), webp);
    }
    tiles.push({ name: icon.name, png: await tile.clone().resize(96, 96).png().toBuffer() });
  }
  console.log(`icon library: wrote ${tiles.length} icons to ${out}`);

  const previewAt = process.argv.indexOf('--preview');
  if (previewAt > 0 && process.argv[previewAt + 1]) {
    const cell = 112;
    const columns = 8;
    const rows = Math.ceil(tiles.length / columns);
    const band = rows * cell;
    const sheet = sharp({
      create: { width: columns * cell, height: band * 2, channels: 4, background: '#F0F3FB' },
    }).composite([
      {
        input: {
          create: { width: columns * cell, height: band, channels: 4, background: '#0B112C' },
        },
        top: band,
        left: 0,
      },
      ...tiles.flatMap(({ png }, i) =>
        [0, band].map((offset) => ({
          input: png,
          left: (i % columns) * cell + 8,
          top: offset + Math.floor(i / columns) * cell + 8,
        })),
      ),
    ]);
    await sheet.png().toFile(resolve(process.argv[previewAt + 1]!));
    console.log(`icon library: preview at ${process.argv[previewAt + 1]}`);
  }
}

await main();
