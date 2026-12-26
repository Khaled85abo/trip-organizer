import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import {
  clearNotifications,
  masterRows,
  pointer,
  reveal,
  setCover,
  setLanguage,
  settle,
  userIdOf,
  waitForNotifications,
  WEB,
  type CastKey,
  type Shot,
  type ShotContext,
} from './harness';
import { translatable, type Words, words } from '../../scripts/guide-words';

/** The list planner, which these shots show (the path planner is the default). */
async function listPlanner(page: Page) {
  await page.context().addCookies([{ name: 'to_planner', value: 'list', url: WEB }]);
}

/**
 * The guide's shot list, in story order (docs/plans/guide.md, 5.1).
 * Times are the story's moments in Stockholm time: the trip runs Friday 11
 * and Saturday 12 June 2027 (scripts/seed-guide.ts).
 */
export const WEEK_BEFORE = '2027-06-03T10:00:00+02:00';
export const TRIP_MORNING = '2027-06-11T08:42:00+02:00';
export const FREE_AFTERNOON = '2027-06-11T14:20:00+02:00';
export const LOST = '2027-06-11T16:10:00+02:00';
export const EVENING_BEFORE = '2027-06-10T19:00:00+02:00';
export const AFTER_LUNCH = '2027-06-11T14:10:00+02:00';
export const DAY_TWO = '2027-06-12T13:30:00+02:00';
export const MONTHS_LATER = '2027-12-08T19:00:00+01:00';

/** The guide trip's own words in the variant's language. */
const pick = (c: ShotContext, w: Words) => w[c.locale];

/** My Trip as members see it, with the weather the app finds for the step in focus. */
const myTrip = (c: ShotContext) => c.url(`/trips/${c.state.tripId}`);

/** Where Ahmed gets lost: the forest path south-west of the harbour. */
const AHMED_LOST = { latitude: 59.2836, longitude: 18.9047 };
let helpRequestId: string | null = null;

/** Ahmed asks for help again, in the variant's language; the last request is sorted first. */
async function freshHelpRequest(c: ShotContext) {
  if (helpRequestId)
    await c.api('jonas', 'resolveHelpRequest', { requestId: helpRequestId }).catch(() => {});
  const { requestId } = await c.api<{ requestId: string }>('ahmed', 'askForHelp', {
    tripId: c.state.tripId,
    kind: 'lost',
    message: pick(c, words.lostMessage),
    location: { lat: AHMED_LOST.latitude, lng: AHMED_LOST.longitude, accuracy: 12 },
    shareMinutes: 30,
  });
  helpRequestId = requestId;
}

/** Sara moves the boat home (story 9): the same step as the seed's, at a new time. */
async function moveBoatHome(c: ShotContext, start: string, end: string) {
  const at = (time: string) => new Date(`2027-06-12T${time}:00+02:00`).toISOString();
  await c.api('sara', 'saveActivity', {
    tripId: c.state.tripId,
    activityId: c.state.ids.boatHome,
    type: 'transport',
    title: translatable(words.boatHome),
    startAt: at(start),
    endAt: at(end),
    location: { name: 'Sandhamn harbour', geo: { lat: 59.2879, lng: 18.9106 } },
    config: {
      mode: 'ferry',
      operator: 'Kick-off charter',
      from: { name: 'Sandhamn' },
      to: { name: 'Strömkajen' },
    },
  });
}

/** The restaurant's link, in the variant's language (the page has its own switch). */
async function openKitchen(page: Page, c: ShotContext) {
  await page.goto(c.state.partnerUrl.replace('/en/', `/${c.locale}/`));
  if (c.locale === 'sv') {
    const svenska = page
      .getByRole('link', { name: 'Svenska' })
      .or(page.getByRole('button', { name: 'Svenska' }));
    if (await svenska.first().isVisible()) await svenska.first().click();
  }
  await expect(page.getByText(c.m('partnerView.print'), { exact: true })).toBeVisible();
}

/** What Ahmed has answered once the trip is near: the boat, lunch, his shirt size, no spa. */
async function ahmedsChoices(c: ShotContext) {
  const { ids } = c.state;
  await c.api('ahmed', 'saveChoice', { activityId: ids.boat, value: { way: 'group' } });
  await c.api('ahmed', 'saveChoice', {
    activityId: ids.lunch,
    value: { dishes: { main: 'salmon', dessert: 'sorbet' }, alcohol: 'no' },
  });
  await c.api('ahmed', 'completeAction', {
    actionId: ids.shirt,
    value: { answers: { size: 'o3' } },
  });
  await c.api('ahmed', 'completeAction', { actionId: ids.spaRsvp, value: { answer: 'no' } });
}

/** Months later the trip is archived (the capture's last test opens it again). */
const archive = (c: ShotContext) =>
  c.api<void>('sara', 'setTripArchived', { tripId: c.state.tripId, archived: true });

/**
 * The chat in the variant's language: the group's few messages (Sara's welcome
 * pinned) and Johan's private line to the organizers. Sent again per language.
 */
let chatIn: string | null = null;
async function chatFor(c: ShotContext) {
  if (chatIn === c.locale) return;
  const trip = { trip: pointer('Trip', c.state.tripId) };
  for (const className of ['Message', 'ChatRead', 'Thread']) await masterRows(className, trip, []);
  const send = (who: CastKey, w: Words, to: { kind: 'trip' } | { kind: 'organizers' }, more = {}) =>
    c.api<{ messageId: string }>(who, 'sendChatMessage', {
      tripId: c.state.tripId,
      to,
      text: pick(c, w),
      clientId: randomUUID(),
      ...more,
    });
  const welcome = await send('sara', words.chatWelcome, { kind: 'trip' });
  await c.api('sara', 'pinChatMessage', { messageId: welcome.messageId, pinned: true });
  const question = await send('maja', words.chatQuestion, { kind: 'trip' });
  const answer = await send(
    'sara',
    words.chatAnswer,
    { kind: 'trip' },
    { replyToId: question.messageId },
  );
  for (const who of ['maja', 'erik'] as const)
    await c.api(who, 'reactToChatMessage', {
      messageId: answer.messageId,
      reaction: 'thanks',
      on: true,
    });
  await send('johan', words.chatPrivate, { kind: 'organizers' });
  chatIn = c.locale;
}

/** An open safety check in the variant's language, answered by some; Ahmed has not. */
let safetyIn: string | null = null;
let safetyId: string | null = null;
async function safetyFor(c: ShotContext) {
  if (safetyIn === c.locale) return;
  if (safetyId) await whenAllowed(() => c.api('sara', 'closeSafetyCheck', { checkId: safetyId }));
  safetyId = null;
  const { checkId } = await whenAllowed(() =>
    c.api<{ checkId: string }>('sara', 'startSafetyCheck', {
      tripId: c.state.tripId,
      message: pick(c, words.safetyMessage),
    }),
  );
  safetyId = checkId;
  for (const who of ['maja', 'erik', 'lina', 'omar', 'jonas'] as const)
    await c.api(who, 'answerSafetyCheck', { checkId, answer: 'safe' });
  safetyIn = c.locale;
}

/** The server lets an organizer start or close only a few safety checks a minute. */
async function whenAllowed<T>(call: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries += 1)
    try {
      return await call();
    } catch (err) {
      if (tries > 8 || !/Too many/.test((err as Error).message)) throw err;
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    }
}

export const shots: Shot[] = [
  // ── An invitation from Sara ────────────────────────────────────
  {
    id: 'invite-email',
    for: 'member/join',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(
        `http://localhost:8025/view/${c.state.pendingInvitations[c.locale].messageId}.html`,
      );
    },
    anchors: {
      join: (page) => page.locator('a[href*="/invite/"]'),
    },
  },
  // ── Six digits ─────────────────────────────────────────────────
  {
    id: 'sign-in-code',
    for: 'member/join',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      const invitation = c.state.pendingInvitations[c.locale];
      await page.goto(c.url(`/invite/${invitation.token}`));
      await page.getByRole('button', { name: c.m('invite.join') }).click();
      // The page knows the invited address only masked: the invitee types it.
      await page.getByLabel(c.m('signIn.email')).fill(invitation.email);
      await page.getByRole('button', { name: c.m('signIn.sendCode') }).click();
      await expect(page.getByLabel(c.m('signIn.code'))).toBeVisible({ timeout: 15_000 });
      await page.getByLabel(c.m('signIn.code')).fill('482');
    },
    anchors: {
      code: (page, c) => page.getByLabel(c.m('signIn.code')),
    },
  },
  {
    id: 'trip-list',
    for: 'member/join',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url('/trips'));
      await expect(page.getByText(pick(c, words.tripTitle)).first()).toBeVisible();
    },
    anchors: {
      trip: (page, c) => page.getByText(pick(c, words.tripTitle)).first(),
    },
  },
  // ── Tell them once ─────────────────────────────────────────────
  {
    id: 'consent',
    for: 'member/needs',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/welcome?again=1`));
      await reveal(page.getByText(c.m('consent.shareTitle')), 90);
    },
    anchors: {
      organizers: (page, c) => page.getByText(c.m('consent.organizers'), { exact: true }),
      partners: (page, c) => page.getByText(c.m('consent.partners'), { exact: true }),
    },
  },
  {
    id: 'profile-allergy',
    for: 'member/needs',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url('/profile'));
      await reveal(page.locator('#allergies-heading'), 90);
    },
    anchors: {
      gluten: (page, c) => page.getByText(c.m('allergens.codes.cereals_gluten'), { exact: true }),
      severe: (page, c) => page.getByText(c.m('allergens.severity.severe'), { exact: true }),
    },
  },
  // ── Things that need you ───────────────────────────────────────
  {
    id: 'todo',
    for: 'member/todos',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/todo`));
      await expect(page.getByRole('heading', { name: c.m('todo.title') })).toBeVisible();
    },
    anchors: {
      ring: (page) =>
        page
          .locator('svg')
          .filter({ has: page.locator('circle') })
          .first(),
      shirt: (page, c) => page.getByText(pick(c, words.shirt)),
    },
  },
  {
    id: 'journey-week-before',
    for: 'member/todos',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(pick(c, words.boat)).first()).toBeVisible();
    },
  },
  // ── Choosing lunch ─────────────────────────────────────────────
  {
    id: 'dish-picker',
    for: 'member/meals',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      await page.getByRole('button', { name: c.m('meal.filterSuits') }).click();
      await reveal(page.getByRole('button', { name: c.m('meal.filterSuits') }), 150);
    },
    anchors: {
      suits: (page, c) => page.getByRole('button', { name: c.m('meal.filterSuits') }),
    },
  },
  // ── How will you get there? ────────────────────────────────────
  {
    id: 'travel-options',
    for: 'member/travel',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.boat}`));
      await reveal(page.getByText(c.m('travel.ways.group'), { exact: true }), 200);
    },
    anchors: {
      group: (page, c) => page.getByText(c.m('travel.ways.group'), { exact: true }),
      rideshare: (page, c) => page.getByText(c.m('travel.ways.rideshare'), { exact: true }),
      own: (page, c) => page.getByText(c.m('travel.ways.own'), { exact: true }),
    },
  },
  {
    id: 'dish-conflict',
    for: 'member/meals',
    stage: 'after',
    as: 'ahmed',
    at: WEEK_BEFORE,
    once: ahmedsChoices,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      await page
        .getByRole('button', { name: c.m('meal.change') })
        .first()
        .click();
      const soup = page.getByText(pick(c, words.soup));
      await reveal(soup, 260);
    },
    anchors: {
      conflict: (page, c) =>
        page.getByText(
          c.m('meal.allergenConflict', {
            allergen: c.m('allergens.codes.cereals_gluten'),
            severity: c.m('allergens.severity.severe'),
          }),
        ),
    },
  },
  // ── The morning of the trip ────────────────────────────────────
  {
    id: 'journey-morning',
    for: 'member/my-trip',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    once: ahmedsChoices,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(pick(c, words.gathering)).first()).toBeVisible();
    },
    anchors: {
      badge: (page) => page.locator('.weather-badge'),
      tabs: (page, c) => page.getByText(c.m('journey.dayShort', { n: 2 })).first(),
    },
  },
  {
    id: 'weather-hours',
    for: 'member/my-trip',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      // The badge opens the hours once the forecast is in (the loading badge is disabled).
      const badge = page.locator('button.weather-badge:not([aria-disabled])').first();
      await expect(badge).toBeVisible({ timeout: 20_000 });
      await badge.click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  {
    id: 'map-morning',
    for: 'member/my-trip',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/map`));
      await expect(page.getByText(c.m('map.directions'), { exact: true }).first()).toBeVisible({
        timeout: 20_000,
      });
      await page.waitForTimeout(2500);
    },
    anchors: {
      directions: (page, c) => page.getByText(c.m('map.directions'), { exact: true }),
      locate: (page, c) => page.getByRole('button', { name: c.m('map.locate') }),
      help: (page, c) => page.getByRole('button', { name: c.m('help.ask') }),
    },
  },
  // ── A free afternoon ───────────────────────────────────────────
  {
    id: 'pods',
    for: 'member/free-time',
    stage: 'after',
    as: 'ahmed',
    at: FREE_AFTERNOON,
    prepare: async (c) => {
      await c.api('ahmed', 'leavePod', { podId: c.state.ids.pod }).catch(() => {});
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.freeTime}`));
      await reveal(page.getByText(c.m('pods.title'), { exact: true }), 120);
    },
    anchors: {
      join: (page, c) => page.getByRole('button', { name: c.m('pods.join') }),
    },
  },
  // ── The plan changes ───────────────────────────────────────────
  {
    id: 'notifications',
    for: 'member/notifications',
    stage: 'serial',
    as: 'ahmed',
    // The real clock: the notification is dated by the server ("just now", not "6 months ago").
    at: null,
    prepare: async (c) => {
      // The server writes a notification in Ahmed's saved language when it sends it, so each
      // language gets its own: set the language, then move the boat so exactly one is sent.
      const ahmed = c.state.cast.ahmed!.email;
      await setLanguage(ahmed, c.locale);
      await moveBoatHome(c, '15:00', '17:00');
      await clearNotifications(ahmed);
      await moveBoatHome(c, '15:20', '17:20');
      await waitForNotifications(ahmed, 1);
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/todo`));
      await settle(page, 1500);
      await page
        .getByRole('button', { name: new RegExp(c.m('notifications.label')) })
        .filter({ visible: true })
        .first()
        .click();
      // The bell's list is a popover with its own heading.
      await expect(
        page.getByRole('heading', { name: c.m('notifications.title'), exact: true }),
      ).toBeVisible();
    },
  },
  // ── Lost on Sandhamn ──────────────────────────────────────────
  {
    id: 'help-sheet',
    for: 'member/help',
    stage: 'after',
    as: 'ahmed',
    at: LOST,
    geo: AHMED_LOST,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/map`));
      await page
        .getByRole('button', { name: c.m('help.ask') })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.getByText(c.m('help.kinds.lost'), { exact: true }).click();
    },
    anchors: {
      lost: (page, c) => page.getByText(c.m('help.kinds.lost'), { exact: true }),
      share: (page, c) => page.getByText(c.m('help.shareLocation'), { exact: true }),
    },
  },
  {
    id: 'help-sharing',
    for: 'member/help',
    stage: 'serial',
    as: 'ahmed',
    at: null,
    geo: AHMED_LOST,
    prepare: (c) => freshHelpRequest(c),
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/map`));
      await page.waitForTimeout(2500);
    },
    anchors: {
      bar: (page, c) => page.getByRole('button', { name: c.m('help.stop') }),
    },
  },
  {
    id: 'guide-map-help',
    for: 'group-guide/help',
    stage: 'serial',
    as: 'jonas',
    at: null,
    geo: { latitude: 59.2879, longitude: 18.9106 },
    // Ahmed's message in the variant's language.
    prepare: (c) => freshHelpRequest(c),
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/map`));
      const pill = page.getByText(c.m('help.requests', { count: 1 })).first();
      await expect(pill).toBeVisible({ timeout: 20_000 });
      await pill.click();
      await expect(page.getByText(c.m('help.sorted'), { exact: true }).first()).toBeVisible();
      await page.waitForTimeout(1500);
    },
    anchors: {
      show: (page, c) => page.getByText(c.m('help.showOnMap'), { exact: true }),
      sorted: (page, c) => page.getByText(c.m('help.sorted'), { exact: true }),
    },
    after: async (c) => {
      if (helpRequestId)
        await c.api('jonas', 'resolveHelpRequest', { requestId: helpRequestId }).catch(() => {});
      await c.api('ahmed', 'stopSharingLocation', { tripId: c.state.tripId }).catch(() => {});
    },
  },
  {
    id: 'emergency',
    for: 'member/help',
    stage: 'after',
    as: 'ahmed',
    at: LOST,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/emergency`));
    },
  },
  // ── The partner: Lena's kitchen ──────────────────────────────────────────
  {
    id: 'kitchen',
    for: 'partner/guests',
    // The real clock: "Updated just now", as the kitchen sees it.
    at: null,
    open: async (page, c) => openKitchen(page, c),
    anchors: {
      guests: (page, c) => page.getByText(c.m('partnerView.guests'), { exact: true }),
      dishes: (page, c) => page.getByText(c.m('partnerView.dishCounts'), { exact: true }),
      print: (page, c) => page.getByText(c.m('partnerView.print'), { exact: true }),
    },
  },
  {
    id: 'kitchen-guests',
    for: 'partner/guests',
    at: null,
    open: async (page, c) => {
      await openKitchen(page, c);
      await reveal(page.getByText(c.m('partnerView.needsTitle'), { exact: true }), 90);
    },
    anchors: {
      severe: (page, c) => page.getByText(c.m('allergens.severity.severe')),
      pen: (page, c) => page.getByText(c.m('partnerView.pen')),
    },
  },
  // ── Organizers: Sara's first trip (desktop) ──────────────────────────────
  {
    id: 'wizard-basics',
    for: 'organizer/start',
    as: 'sara',
    device: 'desktop',
    at: '2027-05-03T10:00:00+02:00',
    open: async (page, c) => {
      await page.goto(c.url('/trips/new'));
      await page.getByLabel(c.m('wizard.fields.title')).fill(pick(c, words.tripTitle));
      await page.getByLabel(c.m('wizard.fields.destination')).fill('Sandhamn');
    },
  },
  {
    id: 'wizard-theme',
    for: 'organizer/start',
    as: 'sara',
    device: 'desktop',
    at: '2027-05-03T10:00:00+02:00',
    open: async (page, c) => {
      await page.goto(c.url('/trips/new'));
      await page.getByLabel(c.m('wizard.fields.title')).fill(pick(c, words.tripTitle));
      await page.getByLabel(c.m('wizard.fields.startDate')).fill('2027-06-11');
      await page.getByLabel(c.m('wizard.fields.endDate')).fill('2027-06-12');
      await page.getByLabel(c.m('wizard.fields.destination')).fill('Sandhamn');
      await page.getByRole('button', { name: c.m('common.next') }).click();
      await expect(page.getByText(c.m('wizard.theme.body'))).toBeVisible();
    },
  },
  {
    id: 'step-gallery',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/plan?add=1`));
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'plan',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await listPlanner(page);
      await page.goto(c.url(`/trips/${c.state.tripId}/plan`));
      await expect(page.getByText(pick(c, words.lunch)).first()).toBeVisible();
    },
  },
  {
    id: 'editor-meal',
    for: 'organizer/choices',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await listPlanner(page);
      await page.goto(c.url(`/trips/${c.state.tripId}/plan`));
      await page.getByText(pick(c, words.lunch)).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      const close = page.getByRole('dialog').getByText(c.m('plan.choicesClose.title'));
      await close.first().scrollIntoViewIfNeeded();
      await close.first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
    },
  },
  {
    id: 'editor-transport',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await listPlanner(page);
      await page.goto(c.url(`/trips/${c.state.tripId}/plan`));
      await page.getByText(pick(c, words.boat)).first().click();
      await expect(page.getByRole('dialog')).toBeVisible();
      const ways = page.getByRole('dialog').getByText(c.m('plan.transport.ways.rideshare')).first();
      await ways.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    },
  },
  {
    id: 'people',
    for: 'organizer/people',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/people`));
    },
  },
  {
    id: 'partners',
    for: 'organizer/partners',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/partners`));
    },
  },
  {
    id: 'dashboard',
    for: 'organizer/progress',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/dashboard`));
      const answers = page.locator('#answers');
      await expect(answers).toBeVisible();
      await page.waitForTimeout(800);
      await reveal(answers, 110);
    },
  },
  {
    id: 'trip-settings',
    for: 'organizer/look',
    // Alone: the cover shows behind every page of the trip.
    stage: 'serial',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    once: async (c) => {
      await setCover(c.state.cast.sara!.email, c.state.tripId, true);
    },
    after: async (c) => {
      await setCover(c.state.cast.sara!.email, c.state.tripId, false);
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/settings`));
      await reveal(page.getByText(c.m('settings.cover.title'), { exact: true }).first(), 90);
    },
  },
  {
    id: 'facilities',
    for: 'organizer/progress',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/facilities`));
    },
  },
  // ── The app at a glance, and the day's companions ────────────────────────
  {
    id: 'settings-sheet',
    for: 'member/around',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(pick(c, words.boat)).first()).toBeVisible();
      await page
        .getByRole('button', { name: c.m('nav.settings'), exact: true })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
    anchors: {
      profile: (page, c) => page.getByRole('dialog').getByText(c.state.cast.ahmed!.name),
      trip: (page, c) => page.getByRole('dialog').getByText(c.m('nav.thisTrip'), { exact: true }),
    },
  },
  {
    id: 'packing',
    for: 'member/packing',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/packing`));
      await expect(page.getByText(c.m('packing.groups.steps'), { exact: true })).toBeVisible();
      await page.waitForTimeout(800);
    },
  },
  {
    id: 'notification-settings',
    for: 'member/notifications',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url('/profile/notifications'));
      const groups = page.getByText(c.m('notificationSettings.groups.title'), { exact: true });
      await expect(groups).toBeVisible();
      await reveal(groups, 90);
    },
  },
  {
    id: 'day-card',
    for: 'member/my-trip',
    stage: 'after',
    as: 'ahmed',
    at: EVENING_BEFORE,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(c.m('dayCard.eveningEyebrow'), { exact: true })).toBeVisible();
      // The weather arrives after the card: its circle is empty until then.
      await expect(page.locator('button.weather-badge')).toBeVisible();
    },
  },
  {
    id: 'today-picture',
    for: 'member/my-trip',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/today`));
      await expect(page.getByRole('button', { name: c.m('todayPicture.save') })).toBeVisible();
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'find-compass',
    for: 'member/map',
    stage: 'after',
    as: 'ahmed',
    at: '2027-06-11T08:20:00+02:00',
    // Ten minutes' walk from the meeting point, by the Royal Opera.
    geo: { latitude: 59.3297, longitude: 18.0704 },
    open: async (page, c) => {
      // Automated Chrome refuses the motion sensors: allowed here, as a member would.
      await page.addInitScript(() => {
        (
          DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }
        ).requestPermission = () => Promise.resolve('granted');
      });
      await page.goto(c.url(`/trips/${c.state.tripId}/find`));
      await page.getByRole('button', { name: c.m('find.start') }).click();
      await page.waitForTimeout(500);
      // The browser has no compass: the phone faces north-east.
      await page.evaluate(() => {
        const name =
          'ondeviceorientationabsolute' in window
            ? 'deviceorientationabsolute'
            : 'deviceorientation';
        for (let i = 0; i < 30; i++)
          window.dispatchEvent(
            new DeviceOrientationEvent(name, { alpha: 315, beta: 40, gamma: 0, absolute: true }),
          );
      });
      await page.waitForTimeout(800);
    },
  },
  {
    id: 'beacon',
    for: 'group-guide/group',
    stage: 'after',
    as: 'jonas',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/find`));
      await page.getByText(c.m('find.beacon'), { exact: true }).click();
      await page.getByRole('button', { name: c.m('find.beaconStart') }).click();
      await page.waitForTimeout(600);
    },
  },
  {
    id: 'offline-notice',
    for: 'member/offline',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(pick(c, words.gathering)).first()).toBeVisible();
      await settle(page, 1200);
      await page.context().setOffline(true);
      await expect(page.getByText(c.m('connection.offlineTitle')).first()).toBeVisible();
    },
  },
  {
    id: 'allergy-card',
    for: 'member/allergy-card',
    stage: 'after',
    as: 'ahmed',
    at: TRIP_MORNING,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/allergy-card`));
      await expect(page.getByRole('button', { name: c.m('allergyCard.fullScreen') })).toBeVisible();
    },
  },
  {
    id: 'meal-check',
    for: 'member/allergy-card',
    stage: 'after',
    as: 'ahmed',
    at: AFTER_LUNCH,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      const question = page.getByText(c.m('mealCheck.question'), { exact: true });
      await expect(question).toBeVisible();
      await reveal(question, 260);
    },
  },
  {
    id: 'passport',
    for: 'member/passport',
    stage: 'after',
    as: 'ahmed',
    at: DAY_TWO,
    once: async (c) => {
      // Stamps are given at the time of the step, which is in 2027: written directly.
      const user = await userIdOf(c.state.cast.ahmed!.email);
      const { ids, tripId } = c.state;
      const stamp = (activity: string, art: string, title: Words, at: string, more = {}) => ({
        user: pointer('_User', user),
        trip: pointer('Trip', tripId),
        activity: pointer('Activity', activity),
        art,
        title: translatable(title),
        tripTitle: translatable(words.tripTitle),
        country: 'SE',
        destination: 'Sandhamn',
        source: 'here',
        at: { __type: 'Date', iso: new Date(at).toISOString() },
        ACL: { [user]: { read: true } },
        ...more,
      });
      await masterRows('PassportStamp', { user: pointer('_User', user) }, [
        stamp(ids.gathering!, 'pin', words.gathering, '2027-06-11T08:40:00+02:00', {
          place: 'Strömkajen',
          rare: 'first',
        }),
        stamp(ids.boat!, 'ferry', words.boat, '2027-06-11T09:20:00+02:00', { place: 'Strömkajen' }),
        stamp(ids.lunch!, 'meal', words.lunch, '2027-06-11T12:40:00+02:00', {
          place: 'Krog Ankaret',
        }),
        stamp(ids.freeTime!, 'kayak', words.freeTime, '2027-06-11T15:00:00+02:00'),
        stamp(ids.dinner!, 'dinner', words.dinner, '2027-06-11T19:10:00+02:00', {
          place: 'Krog Ankaret',
        }),
      ]);
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/passport`));
      await expect(page.getByRole('heading', { name: c.m('passport.title') })).toBeVisible();
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'postcard',
    for: 'member/passport',
    stage: 'after',
    as: 'ahmed',
    at: DAY_TWO,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.freeTime}`));
      await page.getByRole('button', { name: c.m('postcards.send') }).click();
      const dialog = page.getByRole('dialog');
      await dialog
        .getByLabel(c.m('postcards.messageLabel'))
        .first()
        .fill(pick(c, words.postcardMessage));
      await dialog.getByRole('heading').first().click();
      await page.waitForTimeout(800);
    },
  },
  // ── Chat (its messages are written in each language) ─────────────────────
  {
    id: 'chat-hub',
    for: 'member/chat',
    stage: 'serial',
    as: 'ahmed',
    at: null,
    prepare: chatFor,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/chat`));
      await expect(page.getByText(c.m('chat.group.title'), { exact: true })).toBeVisible();
    },
    anchors: {
      group: (page, c) => page.getByText(c.m('chat.group.title'), { exact: true }),
      organizers: (page, c) => page.getByText(c.m('chat.organizers.title'), { exact: true }),
    },
  },
  {
    id: 'chat-group',
    for: 'member/chat',
    stage: 'serial',
    as: 'ahmed',
    at: null,
    prepare: chatFor,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/chat/group`));
      await expect(page.getByText(pick(c, words.chatQuestion)).first()).toBeVisible();
    },
  },
  {
    id: 'chat-organizer',
    for: 'organizer/chat',
    stage: 'serial',
    as: 'sara',
    device: 'desktop',
    at: null,
    prepare: chatFor,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/chat`));
      await expect(page.getByText(pick(c, words.chatPrivate)).first()).toBeVisible();
    },
  },
  // ── Safety check ─────────────────────────────────────────────────────────
  {
    id: 'safety-question',
    for: 'member/safety',
    stage: 'serial',
    as: 'ahmed',
    at: null,
    prepare: safetyFor,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(c.m('safety.question'), { exact: true })).toBeVisible();
    },
  },
  {
    id: 'safety-list',
    for: 'organizer/safety',
    stage: 'serial',
    as: 'sara',
    device: 'desktop',
    at: null,
    prepare: safetyFor,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/safety`));
      await expect(page.getByRole('button', { name: c.m('safety.closeCheck') })).toBeVisible();
    },
    after: async (c) => {
      if (safetyId)
        await whenAllowed(() => c.api('sara', 'closeSafetyCheck', { checkId: safetyId }));
      safetyId = null;
      safetyIn = null;
    },
  },
  // ── Organizers: the path planner and the readiness check ─────────────────
  {
    id: 'plan-path',
    for: 'organizer/plan',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.context().addCookies([{ name: 'to_planner', value: 'path', url: WEB }]);
      await page.goto(c.url(`/trips/${c.state.tripId}/plan`));
      await expect(page.getByText(c.m('plan.style.path'), { exact: true }).first()).toBeVisible();
      await page.waitForTimeout(1200);
      // The day opens on the plus after its last step: move down to lunch.
      await page
        .getByText(pick(c, words.lunch))
        .first()
        .evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForTimeout(1200);
    },
  },
  {
    id: 'readiness',
    for: 'organizer/readiness',
    as: 'sara',
    device: 'desktop',
    // Three days before: the choices that close soon count too.
    at: '2027-06-08T10:00:00+02:00',
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/dashboard`));
      const meter = page.getByText(c.m('planChecker.title'), { exact: true }).first();
      await expect(meter).toBeVisible();
      await page.waitForTimeout(1200);
      await reveal(meter, 110);
    },
  },
  {
    id: 'partner-updates',
    for: 'partner/updates',
    at: null,
    open: async (page, c) => {
      await openKitchen(page, c);
      await reveal(page.getByText(c.m('partnerView.statusTitle'), { exact: true }), 200);
    },
  },
  // ── Memories (archives the trip, then reopens it) ─────────────
  {
    id: 'memories-trip',
    for: 'member/photos',
    stage: 'archived',
    as: 'ahmed',
    at: MONTHS_LATER,
    once: archive,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(c.m('memories.archivedTitle')).first()).toBeVisible();
    },
  },
  {
    id: 'photos',
    for: 'member/photos',
    stage: 'archived',
    as: 'ahmed',
    at: MONTHS_LATER,
    once: archive,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/photos`));
      await page.waitForTimeout(1500);
    },
  },
];
