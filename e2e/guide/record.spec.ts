import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';
import type { HomeView } from '@trip-organizer/shared';
import { liveScreenPath } from '../../apps/web/lib/guide/live';
import { installDevice } from '../../apps/web/lib/guide/device';
import {
  fillPath,
  requestKey,
  type RecordedAnswer,
  type RecordedScreen,
} from '../../apps/web/lib/guide/recording';
import type { ReplayLog } from '../../apps/web/lib/guide/replay';
import { find, openScene, sceneIn, scrollScene } from '../../apps/web/lib/guide/scene';
import { screens, type LiveScreenId } from '../../apps/web/content/guide-screens/screens';
import { demoToken, words } from '../../apps/web/content/guide/words';
import { compose, prune, writeOut, type RawScreen } from './compose';
import {
  api,
  message,
  newContext,
  PARSE,
  parseAs,
  readState,
  ROOT,
  settle,
  storageFor,
  userIdOf,
  WEB,
  type GuideState,
} from './harness';
import { acts, venueToken, type Act } from './story';
import { MAP, trimStreets } from './streets';

/**
 * Records the guide's live screens (docs/plans/guide-live-screens.md, 2.1):
 *
 *   npm run guide:seed && npm run guide:record
 *
 * The story runs once, in English: each act's screens are opened in the app
 * side by side and what the server answered is kept. Together they become
 * `content/guide-screens/recording.json`. Then every live screen is opened: it
 * must ask for nothing that was not recorded and say what the app said;
 * answers no screen needs are dropped.
 *
 * `GUIDE_SCREENS=a,b` records only those again, on the same seed: the others
 * come from the last run (`e2e/guide/.recordings`). `GUIDE_KEEP=1` records
 * nothing and only puts the last run together again.
 */
const only = process.env.GUIDE_SCREENS?.split(',').filter(Boolean);
const keep = Boolean(process.env.GUIDE_KEEP);
const PAGES_AT_ONCE = 5;
const RAW = join(ROOT, 'e2e/guide/.recordings');
const OUT = join(ROOT, 'apps/web/content/guide-screens/recording.json');
const PUBLIC = join(ROOT, 'apps/web/public');
const MEDIA = join(PUBLIC, 'guide/media');

const speech = {
  message,
  word: (key: string) => words[key as keyof typeof words].en,
};

const textOf = async (page: Page) =>
  (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();

/** Several at a time, and every failure told at the end. */
async function sideBySide(ids: LiveScreenId[], work: (id: LiveScreenId) => Promise<void>) {
  const queue = [...ids];
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: PAGES_AT_ONCE }, async () => {
      for (let id = queue.shift(); id; id = queue.shift())
        await work(id).catch((err: Error) => failed.push(`${id}: ${err.message}`));
    }),
  );
  if (failed.length) throw new Error(failed.join('\n\n'));
}

const save = (file: string, body: Buffer | string) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, body);
};

/** The streets a map shows, kept beside the guide: tiles, their index and the labels' letters. */
function keepMap(page: Page, kept: Promise<unknown>[]) {
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (!url.hostname.endsWith('openfreemap.org') || !response.ok()) return;
    kept.push(
      response.body().then((body) => {
        const tile = /(\/\d+\/\d+\/\d+\.pbf)$/.exec(url.pathname);
        const letters = /\/([^/]+)\/(\d+-\d+)\.pbf$/.exec(url.pathname);
        if (tile) return save(join(MAP, tile[1]!), body);
        if (letters) return keepLetters(response.url(), decodeURIComponent(letters[1]!));
        const { attribution, bounds, minzoom, maxzoom } = JSON.parse(body.toString()) as Record<
          string,
          unknown
        >;
        const index = { tilejson: '3.0.0', attribution, bounds, minzoom, maxzoom };
        save(
          join(MAP, 'streets.json'),
          `${JSON.stringify({ ...index, tiles: ['/guide/map/{z}/{x}/{y}.pbf'] })}\n`,
        );
      }),
    );
  });
}

/**
 * Which letters a map asks for first depends on how fast its labels come: both
 * blocks that Swedish names are written with are kept for each font.
 */
const fonts = new Map<string, Promise<void>>();
const keepLetters = (url: string, font: string) => {
  if (!fonts.has(font))
    fonts.set(
      font,
      (async () => {
        for (const range of ['0-255', '256-511']) {
          const letters = await fetch(url.replace(/\d+-\d+(?=\.pbf)/, range));
          if (!letters.ok) throw new Error(`${letters.status} ${letters.url}`);
          save(join(MAP, font, `${range}.pbf`), Buffer.from(await letters.arrayBuffer()));
        }
      })(),
    );
  return fonts.get(font)!;
};

/** A picture's address is signed and short-lived: the picture is kept, and its place told instead. */
async function keepPictures(answers: RecordedAnswer[]) {
  for (const { request, body } of answers) {
    if (!request.includes('/functions/fileUrls')) continue;
    const { files } = (body as { result: { files: Record<string, { url: string }[]> } }).result;
    for (const file of Object.values(files).flat()) {
      const picture = Buffer.from(await (await fetch(file.url)).arrayBuffer());
      const name = `${createHash('sha256').update(picture).digest('hex').slice(0, 12)}.webp`;
      save(join(MEDIA, name), picture);
      file.url = `/guide/media/${name}`;
    }
  }
}

/** The link Ahmed's parents have, where he has given them one. */
async function followToken({ cast, tripId }: GuideState) {
  const home = await api<HomeView>(cast.ahmed!.email, 'myHome', { tripId });
  return home.links[0]?.token ?? '';
}

/** The link's secret stays here: the guide's screen only needs to have one. */
function hideFollowLinks(answers: RecordedAnswer[]) {
  for (const { request, body } of answers)
    if (request.includes('/functions/myHome'))
      for (const link of (body as { result: HomeView }).result.links) link.token = demoToken;
}

/** What the page itself reads on the server: the invitation, the partner's view. */
async function propsOf(id: LiveScreenId, state: GuideState): Promise<unknown> {
  const ask = async (fn: string, params: unknown) => {
    const res = await fetch(`${PARSE}/functions/${fn}`, {
      method: 'POST',
      headers: { 'X-Parse-Application-Id': 'trip-organizer', 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (!res.ok) throw new Error(`${fn}: ${await res.text()}`);
    return ((await res.json()) as { result: unknown }).result;
  };
  if (screens[id].view === 'invite')
    return ask('getInvitationPreview', { token: state.invitation.token });
  if (screens[id].view === 'partner')
    return ask('partnerView', { token: state.partnerUrl.split('/').pop(), refresh: true });
  if (screens[id].view === 'follow') {
    const view = (await ask('followView', { token: await followToken(state) })) as object;
    // When it was asked, which only a page without a connection tells.
    return { ...view, now: new Date(screens[id].at).toISOString() };
  }
  if (screens[id].view === 'venue') return ask('venueView', { token: venueToken });
}

async function tripFor(state: GuideState, email: string, userId: string) {
  const trip = await parseAs<NonNullable<RecordedScreen['trip']>>(
    email,
    `/classes/Trip/${state.tripId}`,
  );
  const where = {
    trip: { __type: 'Pointer', className: 'Trip', objectId: state.tripId },
    user: { __type: 'Pointer', className: '_User', objectId: userId },
  };
  const { results } = await parseAs<{ results: { role: NonNullable<RecordedScreen['role']> }[] }>(
    email,
    `/classes/TripMember?where=${encodeURIComponent(JSON.stringify(where))}&keys=role`,
  );
  const { objectId, title, startDate, endDate, timeZone, theme, coverInfo, emoji, status } = trip;
  return {
    role: results[0]!.role,
    trip: {
      ...{ objectId, title, startDate, endDate, timeZone, theme, coverInfo, emoji, status },
      destination: { name: trip.destination?.name },
    } as NonNullable<RecordedScreen['trip']>,
  };
}

/** One screen in the app, with the server. */
async function record(browser: Browser, id: LiveScreenId, act: Act, since: string) {
  const state = readState();
  const screen = screens[id];
  const person = screen.as ? state.cast[screen.as]! : null;
  const now = act.now ? { since, at: new Date().toISOString() } : null;
  const context = await newContext(browser, screen, person && { person, state });
  await context.addCookies([{ name: 'to_planner', value: screen.planner ?? 'path', url: WEB }]);
  await context.addInitScript(installDevice, {
    place: screen.place ?? null,
    facing: screen.facing ?? null,
  });
  await context.addInitScript((phone) => {
    for (const [key, value] of Object.entries(phone)) localStorage.setItem(key, value);
  }, screen.phone ?? {});
  const page = await context.newPage();
  const answers = new Map<string, unknown>();
  const failed: string[] = [];
  const kept: Promise<unknown>[] = [];
  keepMap(page, kept);
  page.on('response', (response) => {
    const request = response.request();
    if (!request.url().startsWith(PARSE) || request.method() === 'OPTIONS') return;
    const path = request.url().slice(PARSE.length);
    if (path === '/health' || path.startsWith('/files/')) return;
    const key = requestKey(request.method(), path, request.postData());
    if (!response.ok()) failed.push(`${response.status()} ${key.slice(0, 120)}`);
    else
      kept.push(
        response.json().then(
          (body) => answers.set(key, body),
          () => undefined,
        ),
      );
  });
  await page.clock.setFixedTime(new Date(now?.at ?? screen.at));

  const { trip, invitation, partnerLink, venueLink, followLink } = {
    trip: state.tripId,
    followLink: screen.view === 'follow' ? await followToken(state) : '',
    invitation: state.invitation.token,
    partnerLink: state.partnerUrl.split('/').pop()!,
    venueLink: venueToken,
  };
  const path = fillPath(
    screen.path,
    (name) => ({ trip, invitation, partnerLink, venueLink, followLink, ...state.ids })[name]!,
  );
  await page.goto(`${WEB}/en${path}`);
  await settle(page, 200);
  const scene = sceneIn(screen, speech);
  // The same functions the live screen runs, sent into the app's page.
  await page.evaluate(`(${String(openScene)})(${JSON.stringify(scene.open)}, ${String(find)})`);
  await settle(page, 200);
  if (scene.scroll)
    expect(
      await page.evaluate(
        `(${String(scrollScene)})(${JSON.stringify(scene.scroll)}, ${String(find)})`,
      ),
      'the place to scroll to',
    ).toBe(true);
  await settle(page);
  const text = await textOf(page);
  await page.screenshot({ path: join(RAW, `${id}.png`) });
  await Promise.all(kept);
  await context.close();
  expect(failed, 'requests the server refused').toEqual([]);

  const list = [...answers].map(([request, body]) => ({ request, body }));
  await keepPictures(list);
  hideFollowLinks(list);
  const userId = person ? await userIdOf(person.email) : null;
  const raw: RawScreen & { seededAt: string } = {
    id,
    seededAt: state.createdAt,
    now,
    me: person && { userId: userId!, name: person.name, email: person.email },
    ...(person && screen.path.includes('{trip}')
      ? await tripFor(state, person.email, userId!)
      : { trip: null, role: null }),
    props: await propsOf(id, state),
    answers: list,
    text,
  };
  save(join(RAW, `${id}.json`), JSON.stringify(raw));
}

/** Everything recorded on this seed, as one file. */
async function composeAll(state: GuideState) {
  const missing: string[] = [];
  const raws = (Object.keys(screens) as LiveScreenId[]).flatMap((id): RawScreen[] => {
    // The email is not asked for: npm run guide:email writes it.
    if (screens[id].view === 'email')
      return [{ id, now: null, me: null, trip: null, role: null, answers: [], text: '' }];
    const file = join(RAW, `${id}.json`);
    const raw = existsSync(file)
      ? (JSON.parse(readFileSync(file, 'utf8')) as RawScreen & { seededAt: string })
      : null;
    if (raw?.seededAt !== state.createdAt) {
      missing.push(id);
      return [];
    }
    return [raw];
  });
  const people = Object.entries(state.cast).map(
    async ([name, { email }]) => [name, await userIdOf(email).catch(() => '')] as const,
  );
  const cast = Object.fromEntries((await Promise.all(people)).filter(([, id]) => id));
  const recording = compose(
    raws.map((raw) => ({ ...raw, seededAt: undefined }) as RawScreen),
    { ids: { trip: state.tripId, ...cast, ...state.ids }, seededAt: state.createdAt },
  );
  return { recording, raws, missing };
}

const TIME =
  /^(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)|^(mon|tue|wed|thu|fri|sat|sun)|^(am|pm|ago|now|today)$|^(second|minute|hour|day|week|month)s?$/i;
/**
 * The words the app's screen says and the live one does not (`-`), and the
 * other way round (`+`). Dates and times are left
 * out: those of the recording itself move to the story's (compose.ts).
 */
function otherWords(inTheApp: string, here: string): string {
  const words = (text: string) => text.split(/[^\p{L}\p{N}’'-]+/u).filter(Boolean);
  const left = new Map<string, number>();
  for (const w of words(inTheApp)) left.set(w, (left.get(w) ?? 0) + 1);
  for (const w of words(here)) left.set(w, (left.get(w) ?? 0) - 1);
  return [...left]
    .filter(([w, n]) => n && !/\d/.test(w) && !TIME.test(w))
    .map(([w, n]) => `${n > 0 ? '-' : '+'}${w}`)
    .join(' ');
}

/** The live screen, from the recording alone. */
async function check(browser: Browser, raw: RawScreen) {
  const { id } = raw;
  const context = await newContext(browser, screens[id], null);
  const page = await context.newPage();
  const reached: string[] = [];
  const problems: string[] = [];
  page.on('request', (r) => {
    const { origin, pathname } = new URL(r.url());
    if (/^http/.test(origin) && origin !== new URL(WEB).origin) reached.push(r.url());
    if (pathname.startsWith('/guide/'))
      void r.response().then((res) => {
        if (res && !res.ok()) problems.push(`${res.status()} ${pathname}`);
      });
  });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto(`${WEB}${liveScreenPath(id, 'en')}`);
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-guide-screen', /ready|failed/, { timeout: 30_000 });
  await settle(page, 200);
  await page.screenshot({ path: join(RAW, `${id}.live.png`) });
  const replay = await page.evaluate(
    () => (window as Window & { guideReplay?: ReplayLog }).guideReplay!,
  );
  const parts = JSON.parse((await html.getAttribute('data-guide-parts')) ?? '{}') as object;
  const text = await textOf(page);
  await context.close();

  expect.soft(replay.unanswered, `${id}: not recorded`).toEqual([]);
  expect.soft(reached, `${id}: requests that left the page`).toEqual([]);
  expect.soft(problems, `${id}: went wrong`).toEqual([]);
  expect
    .soft(Object.keys(parts), `${id}: its numbered parts`)
    .toEqual(Object.keys(screens[id].parts ?? {}));
  const other = otherWords(raw.text, text);
  // With the server's clock the app stood at today, not at the story's moment: looked at by hand.
  if (!raw.text) return new Set<string>();
  if (raw.now) console.log(`  ${id}, at the story's moment: ${other || 'the same words'}`);
  else expect.soft(other, `${id}: other words than the app`).toBe('');
  return new Set(replay.answered);
}

test('record the guide’s live screens', async ({ browser }) => {
  const state = readState();
  if (Date.now() > Date.parse('2027-04-01'))
    throw new Error('The demo trip is near: move its dates on first (scripts/seed-guide.ts).');
  mkdirSync(RAW, { recursive: true });
  // The last act that changed this demo trip: what came before it cannot be recorded any more.
  const memory = join(RAW, 'played.json');
  const played = existsSync(memory)
    ? (JSON.parse(readFileSync(memory, 'utf8')) as { seededAt: string; act: number })
    : null;
  const last = played?.seededAt === state.createdAt ? played.act : -1;

  for (const who of ['sara', 'ahmed', 'jonas'] as const)
    await storageFor(browser, state.cast[who]!.email, state.createdAt);

  if (!only && !keep) for (const dir of [MAP, MEDIA]) rmSync(dir, { recursive: true, force: true });
  let since = '';
  for (const [i, act] of acts.entries()) {
    const wanted = act.screens.filter(
      (id) => screens[id].view !== 'email' && (!only || only.includes(id)),
    );
    if (!wanted.length || keep) continue;
    if (i < last)
      throw new Error(`The trip is past “${act.name}”: run npm run guide:seed, then record all.`);
    // An act without a beginning looks at what the one before it did.
    if (act.begin || !since) since = new Date().toISOString();
    await act.begin?.(state);
    try {
      await sideBySide(wanted, async (id) => {
        await record(browser, id, act, since);
        console.log(`  ✓ ${id}`);
      });
    } finally {
      await act.end?.(state);
    }
    if (act.begin && i > last) save(memory, JSON.stringify({ seededAt: state.createdAt, act: i }));
  }

  if (!keep) trimStreets();
  const { recording, raws, missing } = await composeAll(state);
  save(OUT, writeOut(recording));
  const used: Record<string, Set<string>> = {};
  await sideBySide(
    raws.map((r) => r.id).filter((id) => !only || only.includes(id)),
    async (id) => {
      used[id] = await check(
        browser,
        raws.find((r) => r.id === id)!,
      );
    },
  );
  if (test.info().errors.length === 0) {
    const kept = prune(recording, used);
    save(OUT, writeOut(kept));
    const { length } = Object.keys(kept.answers);
    console.log(`  ${raws.length} screens, ${length} answers: ${relative(ROOT, OUT)}`);
    dropUnused(MEDIA, writeOut(kept));
  }
  expect(missing, 'screens not recorded on this seed: record all').toEqual([]);
});

function dropUnused(dir: string, text: string) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) if (!text.includes(name)) rmSync(join(dir, name));
}
