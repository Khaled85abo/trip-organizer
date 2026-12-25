import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { expect, type CDPSession, type Page } from '@playwright/test';
import type Sharp from 'sharp';
import { reveal, ROOT, type CastKey, type ShotContext } from './harness';
import { FREE_AFTERNOON, TRIP_MORNING, WEEK_BEFORE } from './shots';

/**
 * The guide's clips (docs/plans/guide.md, 5): a few seconds of a real gesture
 * on the guide's trip, with motion on and a soft dot where the finger is,
 * recorded from Chrome's screencast and encoded with ffmpeg to MP4 (H.264) and
 * WebM (VP9), with a poster. `<Clip id>` plays them in a chapter.
 */
const run = promisify(execFile);
const require = createRequire(import.meta.url);
const sharp = require('sharp') as typeof Sharp;
const CLIPS_DIR = join(ROOT, 'apps/web/public/guide/clips');
export const CLIP_MANIFEST = join(ROOT, 'apps/web/lib/guide/clips.json');

export interface Clip {
  id: string;
  for: string;
  as: CastKey;
  at: string | null;
  prepare?: (c: ShotContext) => Promise<void>;
  /** Gets to where the clip starts; not recorded. */
  open: (page: Page, c: ShotContext) => Promise<void>;
  /** What the clip shows. */
  act: (page: Page, c: ShotContext, touch: Touch) => Promise<void>;
  after?: (c: ShotContext) => Promise<void>;
}

/** The finger, drawn for the viewer: a soft dot that follows touches and fades when lifted. */
export const FINGER_SCRIPT = `(() => {
  const dot = document.createElement('div');
  dot.setAttribute('aria-hidden', 'true');
  dot.style.cssText = 'position:fixed;z-index:2147483647;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:2px solid rgba(255,255,255,.9);box-shadow:0 4px 18px rgba(20,37,74,.35);pointer-events:none;opacity:0;transform:scale(.6);transition:opacity .18s ease,transform .18s ease;left:0;top:0';
  const place = (t) => { dot.style.left = t.clientX + 'px'; dot.style.top = t.clientY + 'px'; };
  const show = (e) => { const t = e.touches[0]; if (!t) return; place(t); dot.style.opacity = '1'; dot.style.transform = 'scale(1)'; };
  const hide = () => { dot.style.opacity = '0'; dot.style.transform = 'scale(.6)'; };
  addEventListener('touchstart', show, { capture: true, passive: true });
  addEventListener('touchmove', (e) => e.touches[0] && place(e.touches[0]), { capture: true, passive: true });
  addEventListener('touchend', hide, { capture: true, passive: true });
  addEventListener('touchcancel', hide, { capture: true, passive: true });
  const add = () => document.body.append(dot);
  if (document.body) add(); else addEventListener('DOMContentLoaded', add);
})();`;

/** Touch gestures through the DevTools protocol, so the page sees a real finger. */
export class Touch {
  constructor(
    private readonly page: Page,
    private readonly cdp: CDPSession,
  ) {}

  private async point(type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) {
    await this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: x!, y: y! }],
    });
  }

  /** A tap in the middle of an element, slow enough to see. */
  async tap(locator: ReturnType<Page['locator']>) {
    // Into the middle of the screen first, clear of the floating tab bar.
    const hidden = await locator.first().evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return top < 120 || bottom > window.innerHeight - 140;
    });
    if (hidden) {
      await locator
        .first()
        .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' }));
      await this.page.waitForTimeout(450);
    }
    const box = await locator.first().boundingBox();
    if (!box) throw new Error('Nothing to tap');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await this.point('touchStart', x, y);
    await this.page.waitForTimeout(140);
    await this.point('touchEnd');
    await this.page.waitForTimeout(350);
  }

  /** A swipe from one point to another, eased like a finger. */
  async swipe(from: { x: number; y: number }, to: { x: number; y: number }, ms = 420) {
    const steps = Math.round(ms / 16);
    await this.point('touchStart', from.x, from.y);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ease = 1 - (1 - t) ** 3;
      await this.point(
        'touchMove',
        from.x + (to.x - from.x) * ease,
        from.y + (to.y - from.y) * ease,
      );
      await this.page.waitForTimeout(16);
    }
    await this.point('touchEnd');
  }
}

interface Frame {
  data: Buffer;
  at: number;
}

/** Records the screen while `act` runs, then encodes the clip and its poster. */
export async function recordClip(
  page: Page,
  clip: Clip,
  c: ShotContext,
): Promise<{ width: number; height: number; seconds: number }> {
  const cdp = await page.context().newCDPSession(page);
  const frames: Frame[] = [];
  cdp.on(
    'Page.screencastFrame',
    (event: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
      frames.push({
        data: Buffer.from(event.data, 'base64'),
        at: event.metadata.timestamp ?? Date.now() / 1000,
      });
      void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId }).catch(() => {});
    },
  );
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 88,
    maxWidth: 780,
    maxHeight: 1688,
  });
  await page.waitForTimeout(400);
  await clip.act(page, c, new Touch(page, cdp));
  await page.waitForTimeout(700);
  const end = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  if (frames.length < 2) throw new Error(`Only ${frames.length} frames recorded`);

  const work = mkdtempSync(join(tmpdir(), 'guide-clip-'));
  try {
    const lines = ['ffconcat version 1.0'];
    frames.forEach((frame, i) => {
      const name = `f${String(i).padStart(5, '0')}.jpg`;
      writeFileSync(join(work, name), frame.data);
      const next = frames[i + 1]?.at ?? Math.max(end, frame.at + 0.1);
      lines.push(`file '${name}'`, `duration ${Math.max(0.001, next - frame.at).toFixed(4)}`);
    });
    // The concat demuxer needs the last file once more for its duration to count.
    lines.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'`);
    writeFileSync(join(work, 'frames.txt'), lines.join('\n'));

    const out = join(CLIPS_DIR, c.locale);
    mkdirSync(out, { recursive: true });
    const input = ['-y', '-f', 'concat', '-safe', '0', '-i', join(work, 'frames.txt')];
    const filter = ['-vf', 'fps=30,scale=780:-2:flags=lanczos,format=yuv420p', '-an'];
    await run('ffmpeg', [
      ...input,
      ...filter,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '26',
      '-movflags',
      '+faststart',
      join(out, `${clip.id}.mp4`),
    ]);
    await run('ffmpeg', [
      ...input,
      ...filter,
      '-c:v',
      'libvpx-vp9',
      '-b:v',
      '0',
      '-crf',
      '38',
      '-row-mt',
      '1',
      join(out, `${clip.id}.webm`),
    ]);
    const poster = await sharp(frames[0]!.data)
      .resize({ width: 780 })
      .webp({ quality: 78 })
      .toFile(join(out, `${clip.id}-poster.webp`));
    const seconds = Math.round((end - frames[0]!.at) * 10) / 10;
    return { width: poster.width, height: poster.height, seconds };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export function recordManifest(
  clip: Clip,
  info: { width: number; height: number; seconds: number },
) {
  const manifest = existsSync(CLIP_MANIFEST)
    ? (JSON.parse(readFileSync(CLIP_MANIFEST, 'utf8')) as Record<string, unknown>)
    : {};
  manifest[clip.id] = { ...info, for: clip.for };
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );
  mkdirSync(dirname(CLIP_MANIFEST), { recursive: true });
  writeFileSync(CLIP_MANIFEST, `${JSON.stringify(sorted, null, 2)}\n`);
}

const pick = (c: ShotContext, en: string, sv: string, ar: string, fi: string, fa: string) =>
  ({ en, sv, ar, fi, fa })[c.locale];

export const clips: Clip[] = [
  {
    id: 'swipe-days',
    for: 'story/trip-morning',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}`));
      await expect(page.locator('button.weather-badge:not([aria-disabled])').first()).toBeVisible({
        timeout: 20_000,
      });
      await page.waitForTimeout(1200);
    },
    act: async (page, _c, touch) => {
      await page.waitForTimeout(500);
      await touch.swipe({ x: 330, y: 560 }, { x: 70, y: 575 }, 380);
      await page.waitForTimeout(1600);
      await touch.swipe({ x: 70, y: 560 }, { x: 330, y: 572 }, 380);
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'choose-lunch',
    for: 'story/choosing-lunch',
    as: 'ahmed',
    at: WEEK_BEFORE,
    prepare: async (c) => {
      await c.api('ahmed', 'saveChoice', {
        activityId: c.state.ids.lunch,
        value: { dishes: { main: 'roots', dessert: 'cake' }, alcohol: 'no' },
      });
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      await page
        .getByRole('button', { name: c.m('meal.change') })
        .first()
        .click();
      await reveal(page.getByRole('button', { name: c.m('meal.filterAll') }), 150);
      await page.waitForTimeout(600);
    },
    act: async (page, c, touch) => {
      await touch.tap(page.getByRole('button', { name: c.m('meal.filterSuits') }));
      await page.waitForTimeout(700);
      // A dish card is the label of its radio, which is named by the dish.
      const dish = (name: string) =>
        page
          .locator('label')
          .filter({ has: page.getByRole('radio', { name }) })
          .first();
      await touch.tap(
        dish(
          pick(
            c,
            'Grilled salmon, dill potatoes',
            'Grillad lax, dillpotatis',
            'سلمون مشوي مع بطاطا بالشبت',
            'Grillattua lohta, tilliperunoita',
            'سالمون کبابی با سیب‌زمینی و شوید',
          ),
        ),
      );
      await page.waitForTimeout(500);
      const sorbet = dish(
        pick(
          c,
          'Lingonberry sorbet',
          'Lingonsorbet',
          'سوربيه التوت البري',
          'Puolukkasorbetti',
          'سوربه توت جنگلی',
        ),
      );
      await sorbet.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await touch.tap(sorbet);
      await page.waitForTimeout(500);
      const confirm = page.getByRole('button', { name: c.m('meal.confirm') });
      await confirm.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await touch.tap(confirm);
      await expect(page.getByText(c.m('meal.savedTitle'), { exact: true })).toBeVisible();
      await page.getByText(c.m('meal.savedTitle'), { exact: true }).scrollIntoViewIfNeeded();
      await page.waitForTimeout(1800);
    },
  },
  {
    id: 'join-pod',
    for: 'story/free-afternoon',
    as: 'ahmed',
    at: FREE_AFTERNOON,
    prepare: async (c) => {
      await c.api('ahmed', 'leavePod', { podId: c.state.ids.pod }).catch(() => {});
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.freeTime}`));
      await reveal(page.getByText(c.m('pods.title'), { exact: true }), 140);
      await page.waitForTimeout(600);
    },
    act: async (page, c, touch) => {
      await page.waitForTimeout(500);
      await touch.tap(page.getByRole('button', { name: c.m('pods.join') }).first());
      await page.waitForTimeout(1800);
    },
    after: async (c) => {
      await c.api('ahmed', 'joinPod', { podId: c.state.ids.pod }).catch(() => {});
    },
  },
];
