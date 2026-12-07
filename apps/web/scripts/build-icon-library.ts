/**
 * Cuts the feature icon library out of the visual direction guide
 * (design/travel_app_visual_direction_and_icon_design_guide.pdf). Run with
 *
 *   npm run icons:library -w @trip-organizer/web [-- --preview <file.png>]
 *
 * after the guide's catalogue changes; the WebP files are committed in
 * public/app-icons. `--preview` also writes a review sheet of every icon on
 * the light and dark page colours.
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
import { appIcons, APP_ICON_MEDALLION_SHARE } from '@/components/icons/catalog';

const here = dirname(fileURLToPath(import.meta.url));
const guide = resolve(
  here,
  '../../../design/travel_app_visual_direction_and_icon_design_guide.pdf',
);
const out = resolve(here, '../public/app-icons');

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

async function main() {
  const img = catalogueImage(readFileSync(guide));
  mkdirSync(out, { recursive: true });
  const size = HALF * 2;
  const tiles: { name: string; png: Buffer }[] = [];
  for (const icon of appIcons) {
    const raw = cutIcon(img, icon.cell);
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
  console.log(`icon library: wrote ${appIcons.length} icons to ${out}`);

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
