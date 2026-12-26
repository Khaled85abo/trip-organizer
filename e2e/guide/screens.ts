import { expect, type Page } from '@playwright/test';
import type { CastKey, Device, ShotContext } from './harness';
import { WEEK_BEFORE } from './shots';

/**
 * The guide's live screens (docs/plans/guide-live-screens.md), each recorded
 * once, in English, by `npm run guide:record`. A screen here also needs its
 * page in `apps/web/app/[locale]/guide-screen/<id>` and its line in
 * `apps/web/lib/guide/live.ts`.
 */
export interface LiveScreenSource {
  id: string;
  /** Where the guide shows it. */
  for: string;
  as: CastKey;
  device?: Device;
  /** The story's moment. */
  at: string;
  /** The address in the app, without the language. */
  path: (c: ShotContext) => string;
  /** Waits until the screen shows what the guide wants to show. */
  shown: (page: Page, c: ShotContext) => Promise<void>;
}

export const screens: LiveScreenSource[] = [
  {
    id: 'packing',
    for: 'member/packing',
    as: 'ahmed',
    at: WEEK_BEFORE,
    path: (c) => `/trips/${c.state.tripId}/packing`,
    shown: (page, c) =>
      expect(page.getByText(c.m('packing.groups.steps'), { exact: true })).toBeVisible(),
  },
];
