/**
 * Today on the lock screen (docs/plans/day-companions.md, section 3): the
 * day's steps, times and places and the organizers' number, drawn on the
 * phone in the trip's colours at the screen's size, with the top left clear
 * for the clock. A web app cannot set the lock screen; the member saves the
 * picture through the share sheet and sets it themselves. Nothing is sent.
 */
export interface LockRow {
  time: string;
  title: string;
  place: string | null;
}

export interface LockScreenData {
  trip: string;
  day: string;
  rows: LockRow[];
  /** "+ 3 more" when the day has more steps than fit. */
  more: (count: number) => string;
  contact: string | null;
  dir: 'ltr' | 'rtl';
  colors: {
    /** Opaque: the page's own background colour. */
    base: string;
    primary: string;
    onPrimary: string;
    soft: string;
    surface: string;
    text: string;
    muted: string;
  };
  font: string;
}

/** A short fingerprint of a day's plan: a saved picture is out of date when it changes. */
export function planSignature(
  steps: {
    id: string;
    startAt: string;
    title: string;
    place?: string | null;
    cancelled?: boolean;
  }[],
): string {
  let h = 0x811c9dc5;
  const text = steps
    .map((s) => [s.id, s.startAt, s.title, s.place ?? '', s.cancelled ? 'x' : ''].join('|'))
    .join('\n');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** The picture's size: the screen in device pixels, at most a large phone's. */
export function lockScreenSize(screen: { width: number; height: number }, dpr: number) {
  const scale = Math.min(dpr || 1, 3);
  let width = Math.round(Math.min(screen.width, screen.height) * scale);
  let height = Math.round(Math.max(screen.width, screen.height) * scale);
  const cap = Math.min(1, 1290 / width, 2796 / height);
  width = Math.round(width * cap);
  height = Math.round(height * cap);
  return { width: Math.max(width, 360), height: Math.max(height, 640) };
}

/** How many rows fit, keeping one for "+ N more" when they do not all fit. */
export function rowsThatFit(count: number, available: number, rowHeight: number) {
  const fit = Math.max(1, Math.floor(available / rowHeight));
  if (count <= fit) return { shown: count, more: 0 };
  return { shown: fit - 1, more: count - (fit - 1) };
}

/** Cuts text to a width with an ellipsis, using the canvas's own measure. */
export function fitText(text: string, width: number, measure: (s: string) => number): string {
  if (measure(text) <= width) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(`${text.slice(0, mid).trimEnd()}…`) <= width) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

export function drawLockScreen(canvas: HTMLCanvasElement, data: LockScreenData) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const rtl = data.dir === 'rtl';
  const pad = W * 0.08;
  const start = rtl ? W - pad : pad;
  const end = rtl ? pad : W - pad;
  const x = (offset: number) => (rtl ? start - offset : start + offset);
  ctx.direction = data.dir;

  // An opaque base first: dark themes' surfaces are translucent, and a lock
  // screen shows whatever a transparent picture leaves to the system.
  ctx.fillStyle = data.colors.base;
  ctx.fillRect(0, 0, W, H);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, data.colors.soft);
  bg.addColorStop(0.45, data.colors.surface);
  bg.addColorStop(1, data.colors.surface);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // A soft sun behind the clock, in the trip's colour.
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.16, 0, W * 0.5, H * 0.16, W * 0.6);
  glow.addColorStop(0, `${data.colors.primary}33`);
  glow.addColorStop(1, `${data.colors.primary}00`);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H * 0.4);

  const font = (weight: number, size: number) => `${weight} ${Math.round(size)}px ${data.font}`;
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = data.colors.muted;
  ctx.font = font(600, W * 0.038);
  ctx.fillText(
    fitText(data.trip, W - 2 * pad, (s) => ctx.measureText(s).width),
    start,
    H * 0.4,
  );
  ctx.fillStyle = data.colors.text;
  ctx.font = font(800, W * 0.07);
  ctx.fillText(
    fitText(data.day, W - 2 * pad, (s) => ctx.measureText(s).width),
    start,
    H * 0.455,
  );

  const top = H * 0.49;
  const bottom = H * (data.contact ? 0.88 : 0.93);
  const rowH = H * 0.072;
  const { shown, more } = rowsThatFit(data.rows.length, bottom - top, rowH);
  const pillW = W * 0.2;
  const pillH = rowH * 0.62;
  data.rows.slice(0, shown).forEach((row, i) => {
    const y = top + i * rowH;
    ctx.fillStyle = data.colors.primary;
    const pillX = rtl ? start - pillW : start;
    ctx.beginPath();
    ctx.roundRect(pillX, y, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.fillStyle = data.colors.onPrimary;
    ctx.font = font(800, W * 0.04);
    ctx.textAlign = 'center';
    ctx.fillText(row.time, pillX + pillW / 2, y + pillH * 0.68);
    ctx.textAlign = 'start';
    const textX = x(pillW + W * 0.04);
    const width = Math.abs(end - textX);
    ctx.fillStyle = data.colors.text;
    ctx.font = font(700, W * 0.044);
    ctx.fillText(
      fitText(row.title, width, (s) => ctx.measureText(s).width),
      textX,
      y + pillH * 0.55,
    );
    if (row.place) {
      ctx.fillStyle = data.colors.muted;
      ctx.font = font(500, W * 0.034);
      ctx.fillText(
        fitText(row.place, width, (s) => ctx.measureText(s).width),
        textX,
        y + pillH * 0.55 + W * 0.05,
      );
    }
  });
  if (more) {
    ctx.fillStyle = data.colors.muted;
    ctx.font = font(700, W * 0.04);
    ctx.fillText(data.more(more), x(pillW + W * 0.04), top + shown * rowH + pillH * 0.55);
  }
  if (data.contact) {
    ctx.fillStyle = data.colors.text;
    ctx.font = font(700, W * 0.038);
    ctx.textAlign = 'center';
    ctx.fillText(
      fitText(data.contact, W - 2 * pad, (s) => ctx.measureText(s).width),
      W / 2,
      H * 0.93,
    );
  }
}

/** Saves the picture: the share sheet where the phone has one, else a download. */
export async function savePicture(
  blob: Blob,
  filename: string,
  title: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/** Where the fingerprint of the last picture saved for a day is kept, on this phone. */
export const lockShotKey = (tripId: string, day: string) => `to_lockshot:${tripId}:${day}`;
