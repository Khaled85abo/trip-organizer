import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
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

const masterHeaders = {
  'X-Parse-Application-Id': APP_ID,
  'X-Parse-Master-Key': MASTER_KEY,
  'Content-Type': 'application/json',
};

/** The trip's own rows that no persona may read. */
export async function masterRead<T>(className: string, where: Record<string, unknown>) {
  const query = encodeURIComponent(JSON.stringify(where));
  const res = await fetch(`${PARSE}/classes/${className}?where=${query}`, {
    headers: masterHeaders,
  });
  if (!res.ok) throw new Error(`${className}: ${await res.text()}`);
  return ((await res.json()) as { results: T[] }).results;
}

/** Changes one of them, where a Cloud function would refuse the date. */
export async function masterWrite(className: string, id: string, fields: Record<string, unknown>) {
  const res = await fetch(`${PARSE}/classes/${className}/${id}`, {
    method: 'PUT',
    headers: masterHeaders,
    body: JSON.stringify(fields),
  });
  if (!res.ok) throw new Error(`${className}: ${await res.text()}`);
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
  const uploadId = await upload(email, tripId, 'cover', picture, 'image/webp');
  return api(email, 'setTripCover', { tripId, uploadId, useAccent: false });
}

/** A file a persona sends, as the app does it. */
async function upload(
  email: string,
  tripId: string,
  purpose: 'cover' | 'document' | 'voice',
  bytes: Buffer,
  type: string,
): Promise<string> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type }), `file.${type.split('/')[1]}`);
  const res = await fetch(`${new URL(PARSE).origin}/uploads?tripId=${tripId}&purpose=${purpose}`, {
    method: 'POST',
    headers: { 'X-Parse-Application-Id': APP_ID, 'X-Parse-Session-Token': await sessionFor(email) },
    body: form,
  });
  const { uploadId, error } = (await res.json()) as { uploadId?: string; error?: string };
  if (!uploadId) throw new Error(`${purpose}: ${error ?? res.status}`);
  return uploadId;
}

/** A photo of a receipt from a shop that does not exist, lying on a table. */
export async function uploadReceipt(
  email: string,
  tripId: string,
  shop: string,
  lines: readonly (readonly [string, string])[],
  total: string,
) {
  const row = (y: number, [left, right]: readonly [string, string], more = '') =>
    `<text x="70" y="${y}" ${more}>${left}</text><text x="530" y="${y}" text-anchor="end" ${more}>${right}</text>`;
  const foot = 270 + lines.length * 52;
  const paper = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200">
    <defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9b48c"/><stop offset="1" stop-color="#b98a5e"/></linearGradient></defs>
    <rect width="900" height="1200" fill="url(#t)"/>
    ${[170, 420, 660, 930].map((y) => `<path d="M0 ${y}H900" stroke="#a57748" stroke-opacity=".45" stroke-width="5"/>`).join('')}
    <g transform="translate(60 ${600 - 0.65 * (foot + 210)}) scale(1.3) rotate(-4 300 ${(foot + 210) / 2})" font-family="Menlo, Courier New, monospace" font-size="29" fill="#33312e">
      <rect x="12" y="16" width="600" height="${foot + 210}" fill="#000" fill-opacity=".16"/>
      <rect width="600" height="${foot + 210}" fill="#fdfbf6"/>
      <text x="300" y="96" font-size="42" font-weight="700" text-anchor="middle">${shop}</text>
      <text x="300" y="146" font-size="25" text-anchor="middle">Stockholm</text>
      <path d="M60 190H540" stroke="#33312e" stroke-dasharray="9 9" stroke-width="3"/>
      ${lines.map((line, i) => row(250 + i * 52, line)).join('')}
      <path d="M60 ${foot - 10}H540" stroke="#33312e" stroke-dasharray="9 9" stroke-width="3"/>
      ${row(foot + 52, ['TOTAL SEK', total], 'font-size="38" font-weight="700"')}
      <text x="300" y="${foot + 136}" font-size="25" text-anchor="middle">Tack!</text>
    </g></svg>`;
  const picture = await sharp(Buffer.from(paper)).webp({ quality: 88 }).toBuffer();
  return upload(email, tripId, 'document', picture, 'image/webp');
}

/** Something that rises and falls like speech for a few seconds: nobody's voice. */
export async function uploadVoice(email: string, tripId: string, seconds: number) {
  const dir = mkdtempSync(join(tmpdir(), 'guide-voice-'));
  try {
    const file = join(dir, 'voice.m4a');
    const speech =
      '0.5*sin(2*PI*(150+25*sin(2*PI*0.7*t))*t)*pow(abs(sin(2*PI*1.9*t)),1.5)*(0.35+0.65*abs(sin(2*PI*0.23*t+0.6)))*gt(sin(2*PI*0.31*t+1)+0.85,0)';
    execFileSync(process.env.FFMPEG_PATH ?? 'ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc='${speech}':d=${seconds}`],
      ...['-c:a', 'aac', '-b:a', '48k', file],
    ]);
    return await upload(email, tripId, 'voice', readFileSync(file), 'audio/mp4');
  } finally {
    rmSync(dir, { recursive: true });
  }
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
