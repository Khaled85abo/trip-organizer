/**
 * Draws the installed app's icons (the PWA manifest, Apple's home screen and
 * the browser tab) from the app's own mark: the travel case on the Home
 * theme's sky-to-peach hero gradient. Run with `npm run icons:build -w
 * @trip-organizer/web` after changing components/art/AppMark.tsx; the PNGs
 * are committed in public/icons. Name files after `--` to write only those.
 */
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { AppMark } from '@/components/art/AppMark';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../public/icons');
mkdirSync(out, { recursive: true });

/** The mark as a nested SVG at `size`, centred in a 512 × 512 square. */
function mark(size: number): string {
  const inner = renderToStaticMarkup(<AppMark />)
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>$/, '');
  const at = (512 - size) / 2;
  return `<svg x="${at}" y="${at}" width="${size}" height="${size}" viewBox="0 0 64 64">${inner}</svg>`;
}

/**
 * `markSize` is the mark's share of the square: maskable icons keep it inside
 * the middle 80 %, which launchers may crop to a circle.
 */
function icon(markSize: number, rounded: boolean): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#D7E0FA"/>
      <stop offset="0.55" stop-color="#E9ECF8"/>
      <stop offset="1" stop-color="#FAE6D8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#sky)"/>
  ${mark(markSize)}
</svg>`);
}

const files: [name: string, px: number, svg: Buffer][] = [
  ['icon-192.png', 192, icon(330, false)],
  ['icon-512.png', 512, icon(330, false)],
  ['icon-maskable-512.png', 512, icon(270, false)],
  // iOS rounds the corners itself and shows transparency as black: full bleed.
  ['apple-touch-icon.png', 180, icon(330, false)],
  // The browser tab: just the mark, a little larger, on rounded sky.
  ['icon-32.png', 32, icon(400, true)],
  // A phone notification's badge (docs/plans/web-push.md): Android paints only
  // its shape, in the status bar, so the case's outline with the plus cut out.
  ['badge-96.png', 96, badge()],
];

function badge(): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 64 64">
  <defs>
    <mask id="plus">
      <rect width="64" height="64" fill="#fff"/>
      <path d="M32 24.5 V39.5 M24.5 32 H39.5" stroke="#000" stroke-width="5" stroke-linecap="round"/>
    </mask>
  </defs>
  <path d="M23 15 V11 Q23 7 27 7 H37 Q41 7 41 11 V15" stroke="#fff" stroke-width="4.5" fill="none" stroke-linecap="round"/>
  <rect x="6" y="14" width="52" height="42" rx="11" fill="#fff" mask="url(#plus)"/>
</svg>`);
}

const only = process.argv.slice(2);
for (const [name, px, svg] of files) {
  if (only.length && !only.includes(name)) continue;
  await sharp(svg).resize(px, px).png({ compressionLevel: 9 }).toFile(resolve(out, name));
  console.log(`app icons: wrote public/icons/${name}`);
}
