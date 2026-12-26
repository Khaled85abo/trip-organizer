import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { requestKey, type Recording } from '../../apps/web/lib/guide/recording';
import type { ReplayLog } from '../../apps/web/lib/guide/replay';
import { cleanRecording } from './cleanRecording';
import {
  newVariantContext,
  PARSE,
  parseAs,
  readState,
  ROOT,
  settle,
  shotContext,
  userIdOf,
  type Shot,
} from './harness';
import { screens } from './screens';

/**
 * Records the guide's live screens (docs/plans/guide-live-screens.md, 2.1):
 *
 *   npm run guide:seed && npm run guide:record
 *
 * Each screen is opened once, in English, and what the server answered is
 * cleaned and saved. Then the live screen itself is opened: answers it does
 * not need are dropped, and it must show the same words as the app.
 * `GUIDE_SCREENS=a,b` records only those.
 */
const only = process.env.GUIDE_SCREENS?.split(',').filter(Boolean);
const OUT = join(ROOT, 'apps/web/content/guide-screens');

const textOf = async (page: Page) =>
  (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();

for (const screen of screens) {
  if (only && !only.includes(screen.id)) continue;
  test(`record ${screen.id}`, async ({ browser }) => {
    const state = readState();
    const c = shotContext(state, { locale: 'en', mode: 'light' });
    const { email, name } = state.cast[screen.as]!;
    const device = screen.device ?? 'phone';
    const asShot = { id: screen.id, as: screen.as, device, at: screen.at } as Shot;
    const file = join(OUT, `${screen.id}.json`);
    const save = (r: Recording) => writeFileSync(file, `${JSON.stringify(r, null, 2)}\n`);

    // The app, with the server.
    const app = await newVariantContext(browser, asShot, c, state);
    const page = await app.newPage();
    const answers = new Map<string, unknown>();
    const failed: string[] = [];
    page.on('response', async (response) => {
      const request = response.request();
      if (!request.url().startsWith(PARSE) || request.method() === 'OPTIONS') return;
      const path = request.url().slice(PARSE.length);
      if (path === '/health') return;
      const key = requestKey(request.method(), path, request.postData());
      if (response.ok()) answers.set(key, await response.json().catch(() => null));
      else failed.push(`${response.status()} ${key.slice(0, 120)}`);
    });
    await page.clock.setFixedTime(new Date(screen.at));
    await page.goto(c.url(screen.path(c)));
    await screen.shown(page, c);
    await settle(page);
    const inTheApp = await textOf(page);
    await app.close();
    expect(failed, 'requests the server refused').toEqual([]);

    const trip = await parseAs<Recording['trip'] & Record<string, unknown>>(
      email,
      `/classes/Trip/${state.tripId}`,
    );
    const userId = await userIdOf(email);
    const member = await parseAs<{ results: { role: Recording['role'] }[] }>(
      email,
      `/classes/TripMember?where=${encodeURIComponent(
        JSON.stringify({
          trip: { __type: 'Pointer', className: 'Trip', objectId: state.tripId },
          user: { __type: 'Pointer', className: '_User', objectId: userId },
        }),
      )}&keys=role`,
    );
    const { objectId, title, startDate, endDate, timeZone, theme, coverInfo, emoji, status } = trip;
    const recording = cleanRecording(
      {
        id: screen.id,
        for: screen.for,
        device,
        at: screen.at,
        path: screen.path(c),
        me: { userId, name, email },
        trip: {
          objectId,
          title,
          startDate,
          endDate,
          timeZone,
          theme,
          coverInfo,
          emoji,
          status,
          destination: { name: trip.destination?.name },
        },
        role: member.results[0]!.role,
        storage: {},
        answers: [...answers].map(([request, body]) => ({ request, body })),
      },
      { ids: { trip: state.tripId, [screen.as]: userId, ...state.ids }, seededAt: state.createdAt },
    );
    mkdirSync(OUT, { recursive: true });
    save(recording);

    // The live screen, from the recording alone.
    const guide = await newVariantContext(
      browser,
      { ...asShot, as: undefined, at: null } as Shot,
      c,
      state,
    );
    const live = await guide.newPage();
    const reached: string[] = [];
    live.on('request', (r) => {
      if (r.url().startsWith(new URL(PARSE).origin)) reached.push(r.url());
    });
    await live.goto(c.url(`/guide-screen/${screen.id}`));
    await expect(live.locator('html[data-guide-screen="ready"]')).toBeAttached();
    await screen.shown(live, c);
    await settle(live);
    const replay = await live.evaluate(
      () => (window as Window & { guideReplay?: ReplayLog }).guideReplay!,
    );
    expect(replay.unanswered, 'requests the recording has no answer for').toEqual([]);
    expect(reached, 'requests that left the page').toEqual([]);
    expect(await textOf(live)).toBe(inTheApp);
    await guide.close();

    const used = new Set(replay.answered);
    save({ ...recording, answers: recording.answers.filter((a) => used.has(a.request)) });
    console.log(
      `  ✓ ${screen.id}: ${used.size} of ${recording.answers.length} answers kept, same words as the app`,
    );
  });
}
