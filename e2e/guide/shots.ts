import { expect, type Page } from '@playwright/test';
import { reveal, setLanguage, settle, WEB, type Shot, type ShotContext } from './harness';

/** The list planner, which these shots show (the path planner is the default). */
async function listPlanner(page: Page) {
  await page.context().addCookies([{ name: 'to_planner', value: 'list', url: WEB }]);
}

/**
 * The guide's shot list, in story order (docs/plans/guide.md, 3.2 and 4.1).
 * Times are the story's moments in Stockholm time: the trip runs Friday 11
 * and Saturday 12 June 2027 (scripts/seed-guide.ts).
 */
export const WEEK_BEFORE = '2027-06-03T10:00:00+02:00';
export const TRIP_MORNING = '2027-06-11T08:42:00+02:00';
export const FREE_AFTERNOON = '2027-06-11T14:20:00+02:00';
export const LOST = '2027-06-11T16:10:00+02:00';
export const DAY_TWO = '2027-06-12T13:30:00+02:00';
export const MONTHS_LATER = '2027-12-08T19:00:00+01:00';

/** The guide trip's own words in the variant's language. */
const pick = (c: ShotContext, en: string, sv: string, ar: string, fi: string, fa: string) =>
  ({ en, sv, ar, fi, fa })[c.locale];

/** My Trip as members see it, with the weather the app finds for the step in focus. */
const myTrip = (c: ShotContext) => c.url(`/trips/${c.state.tripId}`);

async function showText(page: Page, text: string) {
  const found = page.getByText(text, { exact: true });
  await expect(found.first()).toBeVisible({ timeout: 15_000 });
  return found;
}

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
    message: pick(
      c,
      'In the forest, near a red cottage',
      'I skogen, nära en röd stuga',
      'في الغابة، قرب كوخ أحمر',
      'Metsässä, punaisen mökin lähellä',
      'در جنگل، نزدیک یک کلبهٔ قرمز',
    ),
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
    title: {
      default: 'Boat home',
      i18n: { sv: 'Båt hem', ar: 'قارب العودة', fi: 'Vene kotiin', fa: 'قایق برگشت' },
    },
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

export const shots: Shot[] = [
  // ── Story 1 · An invitation from Sara ────────────────────────────────────
  {
    id: 'invite-email',
    for: 'story/invitation',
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
  {
    id: 'invite-page',
    for: 'story/invitation',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/invite/${c.state.pendingInvitations[c.locale].token}`));
      await expect(page.getByRole('button', { name: c.m('invite.join') })).toBeVisible();
    },
    anchors: {
      join: (page, c) => page.getByRole('button', { name: c.m('invite.join') }),
      privacy: (page, c) => page.getByText(c.m('invite.privacy')),
    },
  },
  // ── Story 2 · Six digits ─────────────────────────────────────────────────
  {
    id: 'sign-in-code',
    for: 'story/six-digits',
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
    for: 'story/six-digits',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url('/trips'));
      await expect(
        page
          .getByText(
            pick(
              c,
              'Kick-off on Sandhamn',
              'Kickoff på Sandhamn',
              'انطلاقة الفريق في ساندهامن',
              'Kick-off Sandhamnissa',
              'گردهمایی تیم در ساندهامن',
            ),
          )
          .first(),
      ).toBeVisible();
    },
    anchors: {
      trip: (page, c) =>
        page
          .getByText(
            pick(
              c,
              'Kick-off on Sandhamn',
              'Kickoff på Sandhamn',
              'انطلاقة الفريق في ساندهامن',
              'Kick-off Sandhamnissa',
              'گردهمایی تیم در ساندهامن',
            ),
          )
          .first(),
    },
  },
  // ── Story 3 · Tell them once ─────────────────────────────────────────────
  {
    id: 'consent',
    for: 'story/tell-them-once',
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
    for: 'story/tell-them-once',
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
  // ── Story 4 · Things that need you ───────────────────────────────────────
  {
    id: 'todo',
    for: 'story/things-that-need-you',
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
      shirt: (page, c) =>
        page.getByText(
          pick(
            c,
            'T-shirt size for the team shirt',
            'T-shirtstorlek till lagtröjan',
            'مقاس قميص الفريق',
            'Joukkuepaidan T-paitakoko',
            'سایز تی‌شرت تیم',
          ),
        ),
    },
  },
  {
    id: 'journey-week-before',
    for: 'story/things-that-need-you',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(
        page
          .getByText(
            pick(
              c,
              'Boat to Sandhamn',
              'Båt till Sandhamn',
              'القارب إلى ساندهامن',
              'Vene Sandhamniin',
              'قایق به ساندهامن',
            ),
          )
          .first(),
      ).toBeVisible();
    },
  },
  // ── Story 5 · Choosing lunch ─────────────────────────────────────────────
  {
    id: 'dish-picker',
    for: 'story/choosing-lunch',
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
  {
    id: 'dish-saved',
    for: 'story/choosing-lunch',
    as: 'ahmed',
    at: WEEK_BEFORE,
    prepare: async (c) => {
      await c.api('ahmed', 'saveChoice', {
        activityId: c.state.ids.lunch,
        value: { dishes: { main: 'roots', dessert: 'sorbet' }, alcohol: 'no' },
      });
    },
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      await page
        .getByRole('button', { name: c.m('meal.change') })
        .first()
        .click();
      await page
        .getByRole('radio', {
          name: pick(
            c,
            'Grilled salmon, dill potatoes',
            'Grillad lax, dillpotatis',
            'سلمون مشوي مع بطاطا بالشبت',
            'Grillattua lohta, tilliperunoita',
            'سالمون کبابی با سیب‌زمینی و شوید',
          ),
        })
        .check({ force: true });
      await page.getByRole('button', { name: c.m('meal.confirm') }).click();
      await reveal(await showText(page, c.m('meal.savedTitle')), 260);
    },
  },
  // ── Story 6 · How will you get there? ────────────────────────────────────
  {
    id: 'travel-options',
    for: 'story/getting-there',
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
    for: 'story/choosing-lunch',
    as: 'ahmed',
    at: WEEK_BEFORE,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/activity/${c.state.ids.lunch}`));
      await page
        .getByRole('button', { name: c.m('meal.change') })
        .first()
        .click();
      const soup = page.getByText(
        pick(
          c,
          'Archipelago fish soup with bread',
          'Skärgårdens fisksoppa med bröd',
          'شوربة سمك الأرخبيل مع الخبز',
          'Saariston kalakeitto ja leipää',
          'سوپ ماهی مجمع‌الجزایر با نان',
        ),
      );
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
  // ── Story 7 · The morning of the trip ────────────────────────────────────
  {
    id: 'journey-morning',
    for: 'story/trip-morning',
    as: 'ahmed',
    at: TRIP_MORNING,
    once: async (c) => {
      // Ahmed's choices from chapters 5 and 6, whatever the run captured before.
      await c.api('ahmed', 'saveChoice', {
        activityId: c.state.ids.boat,
        value: { way: 'group' },
      });
      await c.api('ahmed', 'completeAction', {
        actionId: c.state.ids.shirt,
        value: { answers: { size: 'o3' } },
      });
      await c.api('ahmed', 'completeAction', {
        actionId: c.state.ids.spaRsvp,
        value: { answer: 'no' },
      });
    },
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(
        page
          .getByText(
            pick(
              c,
              'We meet at Strömkajen',
              'Samling vid Strömkajen',
              'نلتقي عند Strömkajen',
              'Kokoontuminen Strömkajenilla',
              'دیدار در Strömkajen',
            ),
          )
          .first(),
      ).toBeVisible();
    },
    anchors: {
      badge: (page) => page.locator('.weather-badge'),
      tabs: (page, c) => page.getByText(c.m('map.day', { n: 2 })).first(),
    },
  },
  {
    id: 'weather-hours',
    for: 'story/trip-morning',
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
    for: 'story/trip-morning',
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
  // ── Story 8 · A free afternoon ───────────────────────────────────────────
  {
    id: 'pods',
    for: 'story/free-afternoon',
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
    after: async (c) => {
      await c.api('ahmed', 'joinPod', { podId: c.state.ids.pod });
    },
  },
  // ── Story 9 · The plan changes ───────────────────────────────────────────
  {
    id: 'notifications',
    for: 'story/plan-changes',
    as: 'ahmed',
    // The real clock: the notification is dated by the server ("just now", not "6 months ago").
    at: null,
    once: async (c) => {
      // The notification is written in Ahmed's saved language when it is sent.
      await setLanguage(c.state.cast.ahmed!.email, c.locale);
      await moveBoatHome(c, '15:20', '17:20');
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
  {
    id: 'journey-day-two',
    for: 'story/plan-changes',
    as: 'ahmed',
    at: DAY_TWO,
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(
        page
          .getByText(pick(c, 'Boat home', 'Båt hem', 'قارب العودة', 'Vene kotiin', 'قایق برگشت'))
          .first(),
      ).toBeVisible();
    },
  },
  // ── Story 10 · Lost on Sandhamn ──────────────────────────────────────────
  {
    id: 'help-sheet',
    for: 'story/lost',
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
    for: 'story/lost',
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
    for: 'group-guide',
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
    for: 'story/lost',
    as: 'ahmed',
    at: LOST,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/emergency`));
    },
  },
  // ── The partner: Lena's kitchen ──────────────────────────────────────────
  {
    id: 'kitchen',
    for: 'partner',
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
    for: 'partner',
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
      await page
        .getByLabel(c.m('wizard.fields.title'))
        .fill(
          pick(
            c,
            'Kick-off on Sandhamn',
            'Kickoff på Sandhamn',
            'انطلاقة الفريق في ساندهامن',
            'Kick-off Sandhamnissa',
            'گردهمایی تیم در ساندهامن',
          ),
        );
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
      await page
        .getByLabel(c.m('wizard.fields.title'))
        .fill(
          pick(
            c,
            'Kick-off on Sandhamn',
            'Kickoff på Sandhamn',
            'انطلاقة الفريق في ساندهامن',
            'Kick-off Sandhamnissa',
            'گردهمایی تیم در ساندهامن',
          ),
        );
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
      await expect(
        page
          .getByText(
            pick(
              c,
              'Lunch at Krog Ankaret',
              'Lunch på Krog Ankaret',
              'غداء في Krog Ankaret',
              'Lounas Krog Ankaretissa',
              'ناهار در Krog Ankaret',
            ),
          )
          .first(),
      ).toBeVisible();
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
      await page
        .getByText(
          pick(
            c,
            'Lunch at Krog Ankaret',
            'Lunch på Krog Ankaret',
            'غداء في Krog Ankaret',
            'Lounas Krog Ankaretissa',
            'ناهار در Krog Ankaret',
          ),
        )
        .first()
        .click();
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
      await page
        .getByText(
          pick(
            c,
            'Boat to Sandhamn',
            'Båt till Sandhamn',
            'القارب إلى ساندهامن',
            'Vene Sandhamniin',
            'قایق به ساندهامن',
          ),
        )
        .first()
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
      const ways = page.getByRole('dialog').getByText(c.m('plan.transport.ways.rideshare')).first();
      await ways.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    },
  },
  {
    id: 'people',
    for: 'organizer/invite',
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
    },
  },
  {
    id: 'trip-settings',
    for: 'organizer/look',
    as: 'sara',
    device: 'desktop',
    at: WEEK_BEFORE,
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
  // ── Story 11 · Memories (archives the trip, then reopens it) ─────────────
  {
    id: 'memories-trip',
    for: 'story/memories',
    as: 'ahmed',
    at: MONTHS_LATER,
    once: async (c) => {
      await c.api('sara', 'setTripArchived', { tripId: c.state.tripId, archived: true });
    },
    open: async (page, c) => {
      await page.goto(myTrip(c));
      await expect(page.getByText(c.m('memories.archivedTitle')).first()).toBeVisible();
    },
  },
  {
    id: 'photos',
    for: 'story/memories',
    as: 'ahmed',
    at: MONTHS_LATER,
    open: async (page, c) => {
      await page.goto(c.url(`/trips/${c.state.tripId}/photos`));
      await page.waitForTimeout(1500);
    },
  },
  {
    id: 'trip-list-memories',
    for: 'story/memories',
    as: 'ahmed',
    at: MONTHS_LATER,
    open: async (page, c) => {
      // Old trips, the bottom bar's tab for trips that are over.
      await page.goto(c.url('/trips/past'));
    },
    after: async (c) => {
      await c.api('sara', 'setTripArchived', { tripId: c.state.tripId, archived: false });
    },
  },
];
