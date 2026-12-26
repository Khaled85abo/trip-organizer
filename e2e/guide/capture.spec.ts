import { test } from '@playwright/test';
import {
  captureShot,
  locales,
  modes,
  newVariantContext,
  readState,
  settle,
  shotContext,
  storageFor,
  type Locale,
  type Mode,
  type Shot,
} from './harness';
import { clips, FINGER_SCRIPT, recordClip, recordManifest } from './clips';
import { shots } from './shots';

const only = process.env.GUIDE_SHOTS?.split(',').filter(Boolean);
const stage = process.env.GUIDE_STAGE;
const wantedLocales = (process.env.GUIDE_LOCALES?.split(',') ?? locales) as Locale[];
const wantedModes = (process.env.GUIDE_MODES?.split(',') ?? modes) as Mode[];

/** The personas' browser sessions, made once before the languages are captured side by side. */
test('sign in the cast', async ({ browser }) => {
  const state = readState();
  for (const who of ['sara', 'ahmed', 'jonas'] as const)
    await storageFor(browser, state.cast[who]!.email, state.createdAt);
});

test('capture the guide', async ({ browser }) => {
  const state = readState();
  const failed: string[] = [];
  for (const shot of shots) {
    if (only && !only.includes(shot.id)) continue;
    if (stage && (shot.stage ?? 'before') !== stage) continue;
    const first = shotContext(state, { locale: wantedLocales[0]!, mode: wantedModes[0]! });
    try {
      await shot.once?.(first);
    } catch (err) {
      failed.push(`${shot.id} (once): ${(err as Error).message}`);
      continue;
    }
    for (const locale of wantedLocales)
      for (const mode of wantedModes) {
        const c = shotContext(state, { locale, mode });
        const context = await newVariantContext(browser, shot, c, state);
        const page = await context.newPage();
        try {
          await shot.prepare?.(c);
          if (shot.at) await page.clock.setFixedTime(new Date(shot.at));
          await shot.open(page, c);
          await settle(page);
          await captureShot(page, shot, c);
          console.log(`  ✓ ${shot.id} ${locale} ${mode}`);
        } catch (err) {
          await page
            .screenshot({ path: `test-results/guide-failed-${shot.id}-${locale}-${mode}.png` })
            .catch(() => {});
          const reason = (err as Error).message.split('\n')[0];
          failed.push(`${shot.id} (${locale}, ${mode}): ${reason}`);
          console.log(`  ✘ ${shot.id} ${locale} ${mode}: ${reason}`);
        } finally {
          await context.close();
        }
      }
    await shot
      .after?.(first)
      .catch((err: Error) => failed.push(`${shot.id} (after): ${err.message}`));
  }
  if (failed.length) throw new Error(`${failed.length} shots failed:\n${failed.join('\n')}`);
});

/**
 * The clips, in each language and in light mode (they are short; dark readers
 * see the light ones). `GUIDE_CLIPS=a,b` records only those; `GUIDE_CLIPS=none` none.
 */
const onlyClips = process.env.GUIDE_CLIPS?.split(',').filter(Boolean);

test('record the clips', async ({ browser }) => {
  test.skip(onlyClips?.includes('none') ?? false, 'GUIDE_CLIPS=none');
  test.skip(Boolean(only || stage) && !onlyClips, 'only some shots were asked for');
  const state = readState();
  const failed: string[] = [];
  for (const clip of clips) {
    if (onlyClips && !onlyClips.includes(clip.id)) continue;
    for (const locale of wantedLocales) {
      const c = shotContext(state, { locale, mode: 'light' });
      const context = await newVariantContext(
        browser,
        { ...clip, device: 'phone' } as unknown as Shot,
        c,
        state,
        { motion: true },
      );
      await context.addInitScript(FINGER_SCRIPT);
      const page = await context.newPage();
      try {
        await clip.prepare?.(c);
        if (clip.at) await page.clock.setFixedTime(new Date(clip.at));
        await clip.open(page, c);
        await settle(page);
        const info = await recordClip(page, clip, c);
        if (locale === 'en') recordManifest(clip, info);
        console.log(`  ✓ clip ${clip.id} ${locale} (${info.seconds} s)`);
      } catch (err) {
        await page
          .screenshot({ path: `test-results/guide-failed-clip-${clip.id}-${locale}.png` })
          .catch(() => {});
        const reason = (err as Error).message.split('\n')[0];
        failed.push(`${clip.id} (${locale}): ${reason}`);
        console.log(`  ✘ clip ${clip.id} ${locale}: ${reason}`);
      } finally {
        await context.close();
      }
      await clip.after?.(c).catch(() => {});
    }
  }
  if (failed.length) throw new Error(`${failed.length} clips failed:\n${failed.join('\n')}`);
});

/** The last captures archive the trip; this opens it again for the next run. */
test('reopen the trip', async () => {
  test.skip(Boolean(only || stage) && stage !== 'reopen', 'the trip stays as it is');
  const c = shotContext(readState(), { locale: 'en', mode: 'light' });
  await c.api('sara', 'setTripArchived', { tripId: c.state.tripId, archived: false });
});
