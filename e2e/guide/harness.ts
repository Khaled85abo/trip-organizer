import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import type Sharp from 'sharp';
import { IntlMessageFormat } from 'intl-messageformat';
import { withEnglishSafetyTerms } from '../../apps/web/lib/i18n/safetyTerms';
import {
  formattingLocale,
  languages,
  productionLocales,
  type Language,
} from '../../packages/shared/src/i18n/locales';

/**
 * The guide's capture (docs/plans/guide.md, 5.1): each shot in each language
 * and colour mode, in a fresh browser context with the clock set to the
 * story's moment, saved as WebP for `<Screen>` with the boxes of its anchors
 * for the hotspots. Clips are recorded from the same contexts (clips.ts).
 */
const require = createRequire(import.meta.url);
const sharp = require('sharp') as typeof Sharp;

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const WEB = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
export const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const SHOTS_DIR = join(ROOT, 'apps/web/public/guide/shots');
export const MANIFEST = join(ROOT, 'apps/web/lib/guide/shots.json');
/**
 * Languages are captured by several processes at once (scripts/capture-guide.mjs):
 * each writes its part of the manifest here, and the script merges them.
 */
const PART = process.env.GUIDE_PART;
export const PARTS_DIR = join(ROOT, 'e2e/guide/.parts');
const MANIFEST_OUT = PART ? join(PARTS_DIR, `${PART}.json`) : MANIFEST;
const AUTH_DIR = join(ROOT, 'e2e/.auth');
const STATE = join(ROOT, 'e2e/guide/.state.json');

export const locales = productionLocales;
export type Locale = Language;
/** The browser's own language and region for each captured language. */
const browserLocale: Record<Locale, string> = {
  en: 'en-GB',
  sv: 'sv-SE',
  ar: 'ar',
  fi: 'fi-FI',
  fa: 'fa-IR',
  fr: 'fr-FR',
  de: 'de-DE',
  tr: 'tr-TR',
  es: 'es-ES',
  ru: 'ru-RU',
};
export const modes = ['light', 'dark'] as const;
export type Mode = (typeof modes)[number];

export interface GuideState {
  createdAt: string;
  tripId: string;
  ids: Record<string, string>;
  partnerUrl: string;
  pendingInvitations: Record<Locale, { token: string; messageId: string; email: string }>;
  cast: Record<string, { email: string; name: string }>;
}
export type CastKey =
  'sara' | 'ahmed' | 'jonas' | 'maja' | 'erik' | 'lina' | 'omar' | 'elin' | 'johan';

export function readState(): GuideState {
  if (!existsSync(STATE)) throw new Error('No guide trip: run npm run guide:seed first.');
  return JSON.parse(readFileSync(STATE, 'utf8')) as GuideState;
}

/** The app's own wording for a message key, as `<Ui k>` shows it in the guide. */
const messageFiles = new Map<Locale, Record<string, unknown>>();
export function message(locale: Locale, key: string, params: Record<string, string | number> = {}) {
  if (!messageFiles.has(locale)) {
    const read = (l: string) =>
      JSON.parse(readFileSync(join(ROOT, `apps/web/messages/${l}.json`), 'utf8')) as Record<
        string,
        unknown
      >;
    // As the app serves them: allergens and diets with the English beside them until reviewed.
    messageFiles.set(
      locale,
      withEnglishSafetyTerms(read(locale), read('en'), languages[locale].reviewed),
    );
  }
  let value: unknown = messageFiles.get(locale);
  for (const part of key.split('.')) value = (value as Record<string, unknown> | undefined)?.[part];
  if (typeof value !== 'string') throw new Error(`No message ${key} in ${locale}`);
  return String(new IntlMessageFormat(value, formattingLocale(locale)).format(params));
}

/** A persona's Parse session, for calls the story needs between shots. */
const sessions = new Map<string, string>();
async function sessionFor(email: string): Promise<string> {
  if (!sessions.has(email)) {
    const res = await fetch(`${PARSE}/functions/devSignIn`, {
      method: 'POST',
      headers: { 'X-Parse-Application-Id': APP_ID, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const json = (await res.json()) as { result?: { sessionToken: string }; error?: string };
    if (!json.result) throw new Error(`devSignIn ${email}: ${json.error}`);
    sessions.set(email, json.result.sessionToken);
  }
  return sessions.get(email)!;
}

export async function api<T = unknown>(email: string, fn: string, params: unknown): Promise<T> {
  const res = await fetch(`${PARSE}/functions/${fn}`, {
    method: 'POST',
    headers: {
      'X-Parse-Application-Id': APP_ID,
      'X-Parse-Session-Token': await sessionFor(email),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  const json = (await res.json()) as { result?: T; error?: string };
  if (!res.ok) throw new Error(`${fn}: ${json.error ?? res.status}`);
  return json.result as T;
}

/** A read of Parse's REST API as a persona, with what they may see. */
export async function parseAs<T>(email: string, path: string): Promise<T> {
  const res = await fetch(`${PARSE}${path}`, {
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': await sessionFor(email) },
  });
  if (!res.ok) throw new Error(`${path.split('?')[0]} as ${email}: ${res.status}`);
  return (await res.json()) as T;
}

/** Development only: the guide's data is local, like the seed's (scripts/seed-guide.ts). */
const MASTER_KEY = process.env.PARSE_MASTER_KEY ?? 'dev-master-key-not-for-production';

/**
 * A persona's notifications (the server writes each in the language the
 * persona had when it was sent), read and removed with the master key.
 */
async function notificationsOf(email: string) {
  const session = await sessionFor(email);
  const me = (await (
    await fetch(`${PARSE}/users/me`, {
      headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': session },
    })
  ).json()) as { objectId: string };
  const headers = { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Master-Key': MASTER_KEY };
  const where = encodeURIComponent(
    JSON.stringify({ user: { __type: 'Pointer', className: '_User', objectId: me.objectId } }),
  );
  const res = await fetch(`${PARSE}/classes/Notification?where=${where}&limit=1000`, { headers });
  if (!res.ok) throw new Error(`notifications of ${email}: ${res.status}`);
  const { results } = (await res.json()) as { results: { objectId: string }[] };
  return { headers, ids: results.map((n) => n.objectId) };
}

/** Waits until a persona has at least `count` notifications (they are written after the change). */
export async function waitForNotifications(email: string, count: number) {
  for (let i = 0; i < 50; i++) {
    if ((await notificationsOf(email)).ids.length >= count) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${email} did not get ${count} notification(s)`);
}

/** Creates or deletes the trip's own rows a story needs and no Cloud function can make at another date. */
export async function masterRows(
  className: string,
  where: Record<string, unknown>,
  create: Record<string, unknown>[],
) {
  const headers = {
    'X-Parse-Application-Id': APP_ID,
    'X-Parse-Master-Key': MASTER_KEY,
    'Content-Type': 'application/json',
  };
  const query = encodeURIComponent(JSON.stringify(where));
  const found = await fetch(
    `${PARSE}/classes/${className}?where=${query}&limit=200&keys=objectId`,
    {
      headers,
    },
  );
  const { results = [] } = (await found.json()) as { results?: { objectId: string }[] };
  for (const { objectId } of results)
    await fetch(`${PARSE}/classes/${className}/${objectId}`, { method: 'DELETE', headers });
  for (const row of create) {
    const res = await fetch(`${PARSE}/classes/${className}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`${className}: ${await res.text()}`);
  }
}

export const pointer = (className: string, objectId: string) => ({
  __type: 'Pointer',
  className,
  objectId,
});

export async function userIdOf(email: string): Promise<string> {
  const res = await fetch(`${PARSE}/users/me`, {
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': await sessionFor(email) },
  });
  return ((await res.json()) as { objectId: string }).objectId;
}

/** Removes a persona's notifications, so a shot shows only the one it sends. */
export async function clearNotifications(email: string) {
  const { headers, ids } = await notificationsOf(email);
  await Promise.all(
    ids.map((id) => fetch(`${PARSE}/classes/Notification/${id}`, { method: 'DELETE', headers })),
  );
}

/**
 * The persona's saved language, as Settings saves it: notifications and
 * emails sent to them afterwards are written in it.
 */
export async function setLanguage(email: string, locale: Locale) {
  const headers = {
    'X-Parse-Application-Id': APP_ID,
    'X-Parse-Session-Token': await sessionFor(email),
    'Content-Type': 'application/json',
  };
  const me = (await (await fetch(`${PARSE}/users/me`, { headers })).json()) as { objectId: string };
  const res = await fetch(`${PARSE}/users/${me.objectId}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ locale }),
  });
  if (!res.ok) throw new Error(`setLanguage ${email}: ${res.status}`);
}

/** The persona's browser session, made once per seed through the development sign-in. */
export async function storageFor(
  browser: Browser,
  email: string,
  seededAt: string,
): Promise<string> {
  const file = join(AUTH_DIR, `guide-${email.split('@')[0]}.json`);
  if (existsSync(file) && statSync(file).mtime > new Date(seededAt)) return file;
  mkdirSync(AUTH_DIR, { recursive: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${WEB}/en/sign-in`);
  await page.getByLabel(message('en', 'signIn.email')).fill(email);
  await page
    .getByRole('button', { name: message('en', 'signIn.dev.asAddress', { email }) })
    .click();
  await page.waitForURL('**/en/trips**', { timeout: 30_000 });
  await context.storageState({ path: file });
  await context.close();
  return file;
}

/** The trip's cover for its settings page: the painting's skyline, pastel. Null removes it. */
export async function setCover(email: string, tripId: string, on: boolean) {
  if (!on) return api(email, 'setTripCover', { tripId, uploadId: null });
  const picture = await sharp(join(ROOT, 'apps/web/public/weather/temporary/clear-day-summer.webp'))
    .extract({ left: 0, top: 120, width: 1290, height: 860 })
    .webp({ quality: 90 })
    .toBuffer();
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(picture)], { type: 'image/webp' }), 'cover.webp');
  const res = await fetch(`${new URL(PARSE).origin}/uploads?tripId=${tripId}&purpose=cover`, {
    method: 'POST',
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': await sessionFor(email) },
    body: form,
  });
  const { uploadId, error } = (await res.json()) as { uploadId?: string; error?: string };
  if (!uploadId) throw new Error(`cover: ${error ?? res.status}`);
  return api(email, 'setTripCover', { tripId, uploadId, useAccent: false });
}

export type Device = 'phone' | 'desktop';
const viewports: Record<Device, { width: number; height: number }> = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1024, height: 768 },
};
/** Saved widths: phones at 2×, desktops a little under. */
const savedWidth: Record<Device, number> = { phone: 780, desktop: 1440 };

/** Hidden in every capture: Next.js's development badge and development-only panels. */
const HIDE = `nextjs-portal, [data-dev-only] { display: none !important; }
* { caret-color: transparent !important; }`;

export interface Variant {
  locale: Locale;
  mode: Mode;
}

export interface ShotContext extends Variant {
  state: GuideState;
  /** A path in the app for this variant's language. */
  url: (path: string) => string;
  m: (key: string, params?: Record<string, string | number>) => string;
  api: <T = unknown>(who: CastKey, fn: string, params: unknown) => Promise<T>;
}

/**
 * When a shot can be taken, in order. Shots of `before` and `after` only read
 * the trip (or change it the same way every time), so languages are captured
 * side by side; `serial` ones change what other screens show and run alone.
 */
export const stages = ['before', 'after', 'serial', 'archived'] as const;
export type Stage = (typeof stages)[number];

export interface Shot {
  id: string;
  /** Where the guide shows it, for people reading the list. */
  for: string;
  /** Before Ahmed's choices unless given. */
  stage?: Stage;
  /** Signed out when omitted. */
  as?: CastKey;
  device?: Device;
  /**
   * The browser's clock: the story's moment. `null` keeps the real clock, for
   * screens the server times (a help request's "sharing until").
   */
  at: string | null;
  /** Where the phone is, for the map and sharing a location. */
  geo?: { latitude: number; longitude: number };
  /** Once, before the variants. */
  once?: (c: ShotContext) => Promise<void>;
  /** Before each variant, through the API (resets what the steps change). */
  prepare?: (c: ShotContext) => Promise<void>;
  /** Navigate and get the screen to the state to show. */
  open: (page: Page, c: ShotContext) => Promise<void>;
  /** Named boxes for the guide's hotspots. */
  anchors?: Record<string, (page: Page, c: ShotContext) => Locator>;
  /** Once, after the variants. */
  after?: (c: ShotContext) => Promise<void>;
}

export function shotContext(state: GuideState, variant: Variant): ShotContext {
  return {
    ...variant,
    state,
    url: (path) => `${WEB}/${variant.locale}${path}`,
    m: (key, params) => message(variant.locale, key, params),
    api: (who, fn, params) => api(state.cast[who]!.email, fn, params),
  };
}

export async function newVariantContext(
  browser: Browser,
  shot: Shot,
  variant: Variant,
  state: GuideState,
  { motion = false }: { motion?: boolean } = {},
): Promise<BrowserContext> {
  const device = shot.device ?? 'phone';
  const context = await browser.newContext({
    viewport: viewports[device],
    deviceScaleFactor: 2,
    isMobile: device === 'phone',
    hasTouch: device === 'phone',
    locale: browserLocale[variant.locale],
    timezoneId: 'Europe/Stockholm',
    colorScheme: variant.mode,
    reducedMotion: motion ? 'no-preference' : 'reduce',
    ...(shot.as
      ? { storageState: await storageFor(browser, state.cast[shot.as]!.email, state.createdAt) }
      : {}),
    ...(shot.geo ? { geolocation: shot.geo, permissions: ['geolocation'] } : {}),
  });
  await context.addCookies([
    { name: 'to_mode', value: variant.mode, url: WEB },
    ...(motion ? [] : [{ name: 'to_motion', value: 'reduce', url: WEB }]),
  ]);
  await context.addInitScript((css) => {
    const add = () => {
      const style = document.createElement('style');
      style.dataset.guideCapture = '';
      style.textContent = css;
      document.head.append(style);
    };
    if (document.head) add();
    else document.addEventListener('DOMContentLoaded', add);
  }, HIDE);
  return context;
}

/** Waits until the page has settled: network, fonts, images and a short pause for springs. */
export async function settle(page: Page, ms = 700) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((img) => {
          if (img.complete) return false;
          // Lazy pictures count once they are on screen (they load then).
          const box = img.getBoundingClientRect();
          return img.loading !== 'lazy' || (box.bottom > 0 && box.top < window.innerHeight);
        })
        .map(
          (img) =>
            new Promise((r) => {
              img.addEventListener('load', r, { once: true });
              img.addEventListener('error', r, { once: true });
              setTimeout(r, 8000);
            }),
        ),
    );
  });
  await page.waitForTimeout(ms);
}

/** Scrolls the page so an element's top sits `top` pixels from the top of the view. */
export async function reveal(locator: Locator, top = 120) {
  await locator.first().evaluate((el, offset) => {
    const box = el.getBoundingClientRect();
    window.scrollBy({ top: box.top - offset, behavior: 'instant' });
  }, top);
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface ManifestEntry {
  device: Device;
  width: number;
  height: number;
  for: string;
  anchors: Partial<Record<Locale, Record<string, Box>>>;
}
type Manifest = Record<string, ManifestEntry>;

function readManifest(): Manifest {
  return existsSync(MANIFEST_OUT)
    ? (JSON.parse(readFileSync(MANIFEST_OUT, 'utf8')) as Manifest)
    : {};
}

/** Takes the shot for one variant and records it with its anchors. */
export async function captureShot(page: Page, shot: Shot, c: ShotContext) {
  const device = shot.device ?? 'phone';
  const view = viewports[device];
  const anchors: Record<string, Box> = {};
  for (const [name, find] of Object.entries(shot.anchors ?? {})) {
    const box = await find(page, c)
      .first()
      .boundingBox({ timeout: 3000 })
      .catch(() => null);
    if (!box || box.y + box.height < 0 || box.y > view.height || box.width === 0) {
      console.warn(`  ${shot.id} (${c.locale}): anchor "${name}" is not on screen`);
      continue;
    }
    const round = (n: number) => Math.round(n * 10) / 10;
    anchors[name] = {
      x: round((box.x / view.width) * 100),
      y: round((box.y / view.height) * 100),
      w: round((box.width / view.width) * 100),
      h: round((box.height / view.height) * 100),
    };
  }
  const png = await page.screenshot({ animations: 'disabled', caret: 'hide' });
  const dir = join(SHOTS_DIR, c.locale, c.mode);
  mkdirSync(dir, { recursive: true });
  const width = savedWidth[device];
  const info = await sharp(png)
    .resize({ width })
    .webp({ quality: 80, effort: 5 })
    .toFile(join(dir, `${shot.id}.webp`));

  const manifest = readManifest();
  const entry: ManifestEntry = manifest[shot.id] ?? {
    device,
    width,
    height: info.height,
    for: shot.for,
    anchors: {},
  };
  entry.device = device;
  entry.width = width;
  entry.height = info.height;
  entry.for = shot.for;
  if (c.mode === 'light' || !entry.anchors[c.locale]) entry.anchors[c.locale] = anchors;
  manifest[shot.id] = entry;
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );
  mkdirSync(dirname(MANIFEST_OUT), { recursive: true });
  writeFileSync(MANIFEST_OUT, `${JSON.stringify(sorted, null, 2)}\n`);
}
