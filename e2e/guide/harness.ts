import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import type Sharp from 'sharp';
import { IntlMessageFormat } from 'intl-messageformat';
import { liveSizes } from '../../apps/web/lib/guide/live';

/**
 * What the recording of the guide's live screens works with (record.spec.ts,
 * docs/plans/guide-live-screens.md): the demo trip's people and their sessions,
 * its server, and a browser on the guide's devices.
 */
const require = createRequire(import.meta.url);
const sharp = require('sharp') as typeof Sharp;

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const WEB = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
export const PARSE = process.env.PARSE_SERVER_URL ?? 'http://localhost:1337/parse';
const APP_ID = process.env.PARSE_APP_ID ?? 'trip-organizer';
const AUTH_DIR = join(ROOT, 'e2e/.auth');
const STATE = join(ROOT, 'e2e/guide/.state.json');

export interface GuideState {
  createdAt: string;
  tripId: string;
  ids: Record<string, string>;
  partnerUrl: string;
  invitation: { token: string };
  cast: Record<string, { email: string; name: string }>;
}
export type CastKey =
  'sara' | 'ahmed' | 'jonas' | 'maja' | 'erik' | 'lina' | 'omar' | 'elin' | 'johan';

export function readState(): GuideState {
  if (!existsSync(STATE)) throw new Error('No guide trip: run npm run guide:seed first.');
  return JSON.parse(readFileSync(STATE, 'utf8')) as GuideState;
}

/** The app's own wording for a message key, in the recording's English. */
let messages: Record<string, unknown> | undefined;
export function message(key: string, values: Record<string, string | number> = {}) {
  messages ??= JSON.parse(readFileSync(join(ROOT, 'apps/web/messages/en.json'), 'utf8')) as Record<
    string,
    unknown
  >;
  const text = key
    .split('.')
    .reduce<unknown>((o, part) => (o as Record<string, unknown> | undefined)?.[part], messages);
  if (typeof text !== 'string') throw new Error(`No message ${key}`);
  return String(new IntlMessageFormat(text, 'en').format(values));
}

/** A persona's Parse session, for calls the story makes. */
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

/** Removes a persona's notifications, so the screen shows only the one that follows. */
export async function clearNotifications(email: string) {
  const { headers, ids } = await notificationsOf(email);
  await Promise.all(
    ids.map((id) => fetch(`${PARSE}/classes/Notification/${id}`, { method: 'DELETE', headers })),
  );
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
  await page.getByLabel(message('signIn.email')).fill(email);
  await page.getByRole('button', { name: message('signIn.dev.asAddress', { email }) }).click();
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

type Device = keyof typeof liveSizes;
/** Hidden while recording: Next.js's development badge and development-only panels. */
const HIDE = `nextjs-portal, [data-dev-only] { display: none !important; }
* { caret-color: transparent !important; }`;

/** A browser on one of the guide's devices, signed in as one of the demo trip's people or nobody. */
export async function newContext(
  browser: Browser,
  { device = 'phone' }: { device?: Device },
  as: { person: { email: string }; state: GuideState } | null,
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: liveSizes[device],
    deviceScaleFactor: 2,
    isMobile: device === 'phone',
    hasTouch: device === 'phone',
    locale: 'en-GB',
    timezoneId: 'Europe/Stockholm',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    ...(as ? { storageState: await storageFor(browser, as.person.email, as.state.createdAt) } : {}),
  });
  await context.addCookies([
    { name: 'to_mode', value: 'light', url: WEB },
    { name: 'to_motion', value: 'reduce', url: WEB },
  ]);
  await context.addInitScript((css) => {
    const add = () => {
      const style = document.createElement('style');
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
